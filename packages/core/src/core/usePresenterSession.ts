import { onMounted, onUnmounted, ref, watch } from 'vue'
import type { Ref } from 'vue'
import {
  PresenterStartError,
  buildPresenterUrl,
  canUsePresenter,
  createPresenterChannel,
  createPresenterSessionId,
  getInitialPresenterSession,
  requestFullscreenOnScreen,
  requestScreenDetails,
} from './presenter'
import type { PresenterFailure, PresenterMessage, PresenterScreen } from './presenter'
import { parsePresenterMessage, stripPresenterQueryParams } from './presenterProtocol.ts'
import {
  evaluateAudienceLiveness,
  resolvePresenterSessionTiming,
  shouldMarkAudienceDisconnected,
} from './presenterSessionMachine.ts'
import type { AudienceLivenessReason, PresenterSessionTiming } from './presenterSessionMachine.ts'
import {
  createAudienceInteractionTracker,
  reduceAudienceInteractionState,
} from '../runtime/slideInteraction'
import type { SlideInteractionStore } from '../runtime/slideInteraction'
import type { Locale } from './types'

export type AppRole = 'normal' | 'presenter' | 'audience'

export function usePresenterSession(deps: {
  slideCount: () => number
  currentIndex: Ref<number>
  locale: Ref<Locale>
  locales: readonly Locale[]
  goTo: (index: number) => void
  setLocale: (locale: Locale) => void
  exitFullscreen: () => Promise<void>
  t: (path: string) => string
  interactionStore?: SlideInteractionStore
  timing?: Partial<PresenterSessionTiming>
}) {
  const globalTiming = typeof window !== 'undefined'
    ? (window as unknown as { __SLIDECRAFT_PRESENTER_TIMING__?: Partial<PresenterSessionTiming> }).__SLIDECRAFT_PRESENTER_TIMING__
    : undefined
  const timing = resolvePresenterSessionTiming({ ...globalTiming, ...deps.timing })
  let audienceTracker = createAudienceInteractionTracker()
  const initialSession = getInitialPresenterSession()
  const role = ref<AppRole>(initialSession ? 'presenter' : 'normal')
  const sessionId = ref<string | null>(initialSession)
  const presenterAvailable = canUsePresenter()
  const presenterStarting = ref(false)
  const presenterManual = ref(false)
  const audienceConnected = ref(false)

  let presenterChannel: BroadcastChannel | undefined
  let presenterWindow: Window | null = null
  let connectionTimer: ReturnType<typeof setTimeout> | undefined
  let heartbeatTimer: ReturnType<typeof setInterval> | undefined
  let audienceHeartbeatTimer: ReturnType<typeof setInterval> | undefined
  let livenessTimer: ReturnType<typeof setInterval> | undefined
  let lastPresenterSeenAt = 0
  let presenterEverConnected = false
  let lastAudienceSeenAt = 0
  let disposed = false
  let startAttemptToken = 0

  const clearConnectionTimer = () => {
    if (connectionTimer !== undefined) {
      clearTimeout(connectionTimer)
      connectionTimer = undefined
    }
  }

  const clearIntervalTimers = () => {
    if (heartbeatTimer !== undefined) clearInterval(heartbeatTimer)
    if (audienceHeartbeatTimer !== undefined) clearInterval(audienceHeartbeatTimer)
    if (livenessTimer !== undefined) clearInterval(livenessTimer)
    heartbeatTimer = undefined
    audienceHeartbeatTimer = undefined
    livenessTimer = undefined
  }

  const post = (message: PresenterMessage) => {
    presenterChannel?.postMessage(message)
  }

  const postState = () => {
    if (!presenterChannel) return
    const store = deps.interactionStore
    post({
      type: 'state',
      slideIndex: deps.currentIndex.value,
      locale: deps.locale.value,
      ...(store
        ? {
          steps: { ...store.steps },
          activeTabs: { ...store.activeTabs },
          preview: store.preview ? { ...store.preview } : null,
          previewSeq: store.previewSeq,
        }
        : {}),
    })
  }

  const stripUrlSessionParams = () => {
    try {
      window.history.replaceState(null, '', stripPresenterQueryParams(window.location.href))
    } catch {
      // URL cleanup is best-effort; role and session state are already reset.
    }
  }

  const closePresenterSession = () => {
    clearConnectionTimer()
    clearIntervalTimers()
    presenterChannel?.close()
    presenterChannel = undefined
    audienceConnected.value = false
    presenterManual.value = false
    sessionId.value = null
    lastPresenterSeenAt = 0
    presenterEverConnected = false
    lastAudienceSeenAt = 0
    audienceTracker = createAudienceInteractionTracker()
  }

  const closePresenterPopup = () => {
    if (presenterWindow && presenterWindow !== window) {
      try {
        presenterWindow.close()
      } catch {
        // Cross-window close can fail after navigation.
      }
    }
    presenterWindow = null
  }

  const teardownAudience = (options: { notifyPeer: boolean; closePopup: boolean }) => {
    if (role.value !== 'audience') return
    role.value = 'normal'
    if (options.notifyPeer) post({ type: 'exit' })
    if (options.closePopup) {
      closePresenterPopup()
    } else {
      presenterWindow = null
    }
    closePresenterSession()
    void deps.exitFullscreen()
  }

  const endAudienceSession = () => {
    teardownAudience({ notifyPeer: true, closePopup: true })
  }

  const closePresenterWindow = (notifyAudience: boolean) => {
    if (role.value !== 'presenter') return
    startAttemptToken += 1
    if (notifyAudience) post({ type: 'exit' })
    role.value = 'normal'
    stripUrlSessionParams()
    closePresenterSession()
    window.close()
  }

  const handleAudienceMessage = (event: MessageEvent) => {
    const message = parsePresenterMessage(event.data)
    if (!message) return

    if (message.type === 'presenter-ready') {
      presenterEverConnected = true
      lastPresenterSeenAt = Date.now()
      audienceConnected.value = true
      clearConnectionTimer()
      postState()
      post({ type: 'audience-ready' })
    } else if (message.type === 'state') {
      lastPresenterSeenAt = Date.now()
      presenterEverConnected = true
      audienceConnected.value = true
      clearConnectionTimer()
      if (
        Number.isInteger(message.slideIndex)
        && message.slideIndex >= 0
        && message.slideIndex < deps.slideCount()
      ) {
        deps.goTo(message.slideIndex)
      }
      if (deps.locales.includes(message.locale)) deps.setLocale(message.locale)
      if (deps.interactionStore) {
        const result = reduceAudienceInteractionState(audienceTracker, message)
        audienceTracker = result.tracker
        deps.interactionStore.applyAudiencePatch(result.patch)
      }
    } else if (message.type === 'heartbeat') {
      lastPresenterSeenAt = Date.now()
    } else if (message.type === 'exit') {
      teardownAudience({ notifyPeer: false, closePopup: true })
    }
  }

  const handlePresenterMessage = (event: MessageEvent) => {
    const message = parsePresenterMessage(event.data)
    if (!message) return

    if (message.type === 'audience-ready') {
      lastAudienceSeenAt = Date.now()
      audienceConnected.value = true
      postState()
    } else if (message.type === 'state') {
      lastAudienceSeenAt = Date.now()
    } else if (message.type === 'heartbeat') {
      lastAudienceSeenAt = Date.now()
    } else if (message.type === 'exit') {
      closePresenterWindow(false)
    }
  }

  const checkLiveness = () => {
    if (disposed) return
    if (role.value === 'presenter') {
      if (shouldMarkAudienceDisconnected({
        connected: audienceConnected.value,
        now: Date.now(),
        lastSeenAt: lastAudienceSeenAt,
        graceMs: timing.audienceLivenessGraceMs,
      })) {
        audienceConnected.value = false
      }
      return
    }

    if (role.value === 'audience') {
      let popupClosed = false
      if (presenterWindow) {
        try {
          popupClosed = presenterWindow.closed === true
        } catch {
          popupClosed = false
        }
      }
      const reason = evaluateAudienceLiveness({
        now: Date.now(),
        lastSeenAt: lastPresenterSeenAt,
        graceMs: timing.presenterLivenessGraceMs,
        popupClosed,
        hasConnectedOnce: presenterEverConnected,
      })
      if (reason !== 'none') handleAudienceDisconnect(reason)
    }
  }

  const handleAudienceDisconnect = (reason: Exclude<AudienceLivenessReason, 'none'>) => {
    teardownAudience({ notifyPeer: false, closePopup: reason === 'popup-closed' })
  }

  const startHeartbeatLoops = () => {
    clearIntervalTimers()
    if (role.value === 'presenter') {
      heartbeatTimer = setInterval(() => {
        if (!disposed && role.value === 'presenter') post({ type: 'heartbeat' })
      }, timing.presenterHeartbeatIntervalMs)
    } else if (role.value === 'audience') {
      audienceHeartbeatTimer = setInterval(() => {
        if (!disposed && role.value === 'audience') post({ type: 'heartbeat' })
      }, timing.audienceHeartbeatIntervalMs)
    }
    livenessTimer = setInterval(checkLiveness, timing.livenessIntervalMs)
  }

  const setupAudienceChannel = (id: string) => {
    const channel = createPresenterChannel(id)
    presenterChannel = channel
    channel.onmessage = handleAudienceMessage
  }

  const setupPresenterChannel = (id: string) => {
    const channel = createPresenterChannel(id)
    presenterChannel = channel
    channel.onmessage = handlePresenterMessage
    post({ type: 'presenter-ready' })
    postState()
  }

  const openPresenterPopup = (id: string, features: string): Window => {
    let popup: Window | null = null
    try {
      popup = window.open(
        buildPresenterUrl(id, deps.currentIndex.value),
        `slidecraft-presenter-${id}`,
        features,
      )
    } catch {
      popup = null
    }
    presenterWindow = popup
    if (!popup) throw new PresenterStartError('popup')
    return popup
  }

  const watchPresenterConnection = () => {
    clearConnectionTimer()
    connectionTimer = setTimeout(() => {
      connectionTimer = undefined
      if (!disposed && role.value === 'audience' && !audienceConnected.value) {
        void rollbackPresenter('sync')
      }
    }, timing.handshakeTimeoutMs)
  }

  const rollbackPresenter = async (failure: PresenterFailure) => {
    role.value = 'normal'
    closePresenterPopup()
    closePresenterSession()
    stripUrlSessionParams()
    await deps.exitFullscreen()
    if (!disposed) window.alert(deps.t(`app.presenterErrors.${failure}`))
  }

  const startManualPresenter = () => {
    closePresenterPopup()
    closePresenterSession()

    const id = createPresenterSessionId()
    sessionId.value = id
    presenterManual.value = true
    role.value = 'audience'
    try {
      setupAudienceChannel(id)
    } catch {
      closePresenterSession()
      throw new PresenterStartError('sync')
    }

    openPresenterPopup(id, 'popup=yes,width=1200,height=800')
    watchPresenterConnection()
    startHeartbeatLoops()
  }

  const startPresenter = async () => {
    if (!presenterAvailable || presenterStarting.value || role.value !== 'normal') return
    presenterStarting.value = true
    const token = ++startAttemptToken
    const isStale = () => disposed || token !== startAttemptToken
    let openedWindow: Window | null = null

    const cleanupStale = async () => {
      if (openedWindow && openedWindow !== window) {
        try {
          openedWindow.close()
        } catch {
          // Ignore close failures during teardown.
        }
      }
      if (document.fullscreenElement) await deps.exitFullscreen()
    }

    try {
      let details
      try {
        details = await requestScreenDetails()
      } catch {
        throw new PresenterStartError('permission')
      }
      if (isStale()) {
        await cleanupStale()
        return
      }

      if (details.screens.length < 2) throw new PresenterStartError('no-screen')
      const presenterScreen: PresenterScreen = details.currentScreen
      const audienceScreen = details.screens.find((screen) => (
        screen !== presenterScreen && !screen.isInternal
      )) ?? details.screens.find((screen) => screen !== presenterScreen)
      if (!audienceScreen) throw new PresenterStartError('no-screen')

      const id = createPresenterSessionId()
      sessionId.value = id
      role.value = 'audience'
      try {
        setupAudienceChannel(id)
      } catch {
        throw new PresenterStartError('sync')
      }

      try {
        await requestFullscreenOnScreen(audienceScreen)
      } catch {
        if (isStale()) {
          await cleanupStale()
          return
        }
        throw new PresenterStartError('fullscreen')
      }
      if (isStale()) {
        await cleanupStale()
        return
      }

      const presenterFeatures = [
        'popup=yes',
        `left=${presenterScreen.availLeft}`,
        `top=${presenterScreen.availTop}`,
        `width=${presenterScreen.availWidth}`,
        `height=${presenterScreen.availHeight}`,
      ].join(',')
      openedWindow = openPresenterPopup(id, presenterFeatures)
      if (isStale()) {
        await cleanupStale()
        return
      }
      watchPresenterConnection()
      startHeartbeatLoops()
    } catch (error) {
      if (isStale()) {
        await cleanupStale()
        return
      }
      let failure = error instanceof PresenterStartError ? error.failure : 'sync'
      if (failure === 'permission' || failure === 'fullscreen') {
        try {
          startManualPresenter()
          return
        } catch (fallbackError) {
          failure = fallbackError instanceof PresenterStartError ? fallbackError.failure : 'sync'
        }
      }
      if (!isStale()) await rollbackPresenter(failure)
    } finally {
      if (!disposed && token === startAttemptToken) presenterStarting.value = false
    }
  }

  watch([deps.currentIndex, deps.locale], () => {
    if (role.value === 'presenter') postState()
  })

  if (deps.interactionStore) {
    watch(
      () => [deps.interactionStore!.steps, deps.interactionStore!.activeTabs, deps.interactionStore!.previewSeq] as const,
      () => {
        if (role.value === 'presenter') postState()
      },
      { deep: true },
    )
  }

  onMounted(() => {
    if (role.value === 'presenter' && sessionId.value) {
      try {
        setupPresenterChannel(sessionId.value)
        startHeartbeatLoops()
      } catch {
        role.value = 'normal'
        closePresenterSession()
        stripUrlSessionParams()
        window.alert(deps.t('app.presenterErrors.sync'))
        window.close()
      }
    }
  })

  onUnmounted(() => {
    disposed = true
    startAttemptToken += 1
    closePresenterSession()
    closePresenterPopup()
  })

  return {
    role,
    sessionId,
    presenterAvailable,
    presenterStarting,
    presenterManual,
    audienceConnected,
    startPresenter,
    closePresenterWindow,
    endAudienceSession,
  }
}

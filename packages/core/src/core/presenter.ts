import type { Locale } from './types'
import { buildPresenterUrlFrom, parsePresenterSessionFromUrl } from './presenterProtocol.ts'

export type PresenterFailure = 'permission' | 'no-screen' | 'popup' | 'fullscreen' | 'sync'

export interface PresenterScreen {
  availLeft: number
  availTop: number
  availWidth: number
  availHeight: number
  isInternal: boolean
}

interface ScreenDetails {
  screens: PresenterScreen[]
  currentScreen: PresenterScreen
}

type ScreenDetailsWindow = Window & {
  getScreenDetails?: () => Promise<ScreenDetails>
}

type ScreenFullscreenElement = HTMLElement & {
  requestFullscreen: (options?: { screen?: PresenterScreen }) => Promise<void>
}

export type PresenterMessage =
  | { type: 'presenter-ready' }
  | { type: 'audience-ready' }
  | {
    type: 'state'
    slideIndex: number
    locale: Locale
    steps?: Record<string, number>
    activeTabs?: Record<string, string>
    preview?: { slideId: string; src: string } | null
    previewSeq?: number
  }
  | { type: 'heartbeat' }
  | { type: 'exit' }

export class PresenterStartError extends Error {
  readonly failure: PresenterFailure

  constructor(failure: PresenterFailure) {
    super(failure)
    this.failure = failure
  }
}

export const canUsePresenter = () => (
  typeof (window as ScreenDetailsWindow).getScreenDetails === 'function'
  && 'BroadcastChannel' in window
)

export const requestScreenDetails = () => {
  const getScreenDetails = (window as ScreenDetailsWindow).getScreenDetails
  if (!getScreenDetails) return Promise.reject(new PresenterStartError('permission'))
  return getScreenDetails.call(window)
}

export const requestFullscreenOnScreen = (screen: PresenterScreen) => (
  (document.documentElement as ScreenFullscreenElement).requestFullscreen({ screen })
)

export const createPresenterChannel = (sessionId: string) => (
  new BroadcastChannel(`slidecraft-presenter:${sessionId}`)
)

export const createPresenterSessionId = () => {
  if (typeof window.crypto?.randomUUID === 'function') return window.crypto.randomUUID()
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export const buildPresenterUrl = (sessionId: string, slideIndex: number) => (
  buildPresenterUrlFrom(window.location.href, sessionId, slideIndex)
)

export const getInitialPresenterSession = () => (
  parsePresenterSessionFromUrl(window.location.search)
)

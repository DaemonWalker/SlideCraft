import type { Locale } from '../i18n'

export type PresenterFailure = 'permission' | 'retry-after-permission' | 'no-screen' | 'popup' | 'fullscreen' | 'sync'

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
  | { type: 'state'; slideIndex: number; locale: Locale }
  | { type: 'exit' }

export class PresenterStartError extends Error {
  constructor(public readonly failure: PresenterFailure) {
    super(failure)
  }
}

export const canUsePresenter = () => (
  typeof (window as ScreenDetailsWindow).getScreenDetails === 'function'
  && 'BroadcastChannel' in window
)

export const getWindowManagementPermissionState = async (): Promise<PermissionState | null> => {
  if (!navigator.permissions?.query) return null
  try {
    const status = await navigator.permissions.query({
      name: 'window-management',
    } as unknown as PermissionDescriptor)
    return status.state
  } catch {
    return null
  }
}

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

export const buildPresenterUrl = (sessionId: string, slideIndex: number) => {
  const url = new URL(window.location.href)
  url.searchParams.set('presenter', '1')
  url.searchParams.set('session', sessionId)
  url.hash = `/${slideIndex + 1}`
  return url.href
}

export const getInitialPresenterSession = () => {
  const params = new URLSearchParams(window.location.search)
  return params.get('presenter') === '1' ? params.get('session') : null
}

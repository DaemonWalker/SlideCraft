import type { Locale } from './types'
import type { PresenterMessage } from './presenter'

const LOCALES: readonly Locale[] = ['zh-CN', 'ja', 'en']

export const parsePresenterSessionFromUrl = (search: string): string | null => {
  const params = new URLSearchParams(search)
  if (params.get('presenter') !== '1') return null
  const session = params.get('session')
  return session && session.trim() ? session : null
}

export const buildPresenterUrlFrom = (
  baseUrl: string,
  sessionId: string,
  slideIndex: number,
): string => {
  const url = new URL(baseUrl)
  url.searchParams.set('presenter', '1')
  url.searchParams.set('session', sessionId)
  url.hash = `/${slideIndex + 1}`
  return url.href
}

export const stripPresenterQueryParams = (url: string): string => {
  const isAbsolute = /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(url)
  const parsed = new URL(url, 'http://localhost')
  parsed.searchParams.delete('presenter')
  parsed.searchParams.delete('session')
  return isAbsolute ? parsed.href : `${parsed.pathname}${parsed.search}${parsed.hash}`
}

export const parsePresenterMessage = (data: unknown): PresenterMessage | null => {
  if (!data || typeof data !== 'object') return null
  const record = data as Record<string, unknown>

  switch (record.type) {
    case 'presenter-ready':
      return { type: 'presenter-ready' }
    case 'audience-ready':
      return { type: 'audience-ready' }
    case 'heartbeat':
      return { type: 'heartbeat' }
    case 'exit':
      return { type: 'exit' }
    case 'state':
      if (
        typeof record.slideIndex === 'number'
        && Number.isInteger(record.slideIndex)
        && record.slideIndex >= 0
        && typeof record.locale === 'string'
        && LOCALES.includes(record.locale as Locale)
      ) {
        return { type: 'state', slideIndex: record.slideIndex, locale: record.locale as Locale }
      }
      return null
    default:
      return null
  }
}

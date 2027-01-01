import type { Locale } from './types'
import type { PresenterMessage } from './presenter'

const LOCALES: readonly Locale[] = ['zh-CN', 'ja', 'en']

const isPlainRecord = (value: unknown): value is Record<string, unknown> => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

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
    case 'state': {
      if (
        typeof record.slideIndex !== 'number'
        || !Number.isInteger(record.slideIndex)
        || record.slideIndex < 0
        || typeof record.locale !== 'string'
        || !LOCALES.includes(record.locale as Locale)
      ) {
        return null
      }

      let steps: Record<string, number> | undefined
      if (record.steps !== undefined) {
        if (!isPlainRecord(record.steps)) return null
        steps = {}
        for (const [key, value] of Object.entries(record.steps)) {
          if (!key || typeof value !== 'number' || !Number.isInteger(value) || value < 0) return null
          steps[key] = value
        }
      }

      let activeTabs: Record<string, string> | undefined
      if (record.activeTabs !== undefined) {
        if (!isPlainRecord(record.activeTabs)) return null
        activeTabs = {}
        for (const [key, value] of Object.entries(record.activeTabs)) {
          if (!key || typeof value !== 'string') return null
          activeTabs[key] = value
        }
      }

      let preview: { slideId: string; src: string } | null | undefined
      if (record.preview !== undefined) {
        if (record.preview === null) {
          preview = null
        } else if (
          isPlainRecord(record.preview)
          && typeof record.preview.slideId === 'string'
          && record.preview.slideId.trim().length > 0
          && typeof record.preview.src === 'string'
          && record.preview.src.length > 0
        ) {
          preview = { slideId: record.preview.slideId, src: record.preview.src }
        } else {
          return null
        }
      }

      let previewSeq: number | undefined
      if (record.previewSeq !== undefined) {
        if (typeof record.previewSeq !== 'number' || !Number.isInteger(record.previewSeq) || record.previewSeq < 0) return null
        previewSeq = record.previewSeq
      }

      return {
        type: 'state',
        slideIndex: record.slideIndex,
        locale: record.locale as Locale,
        ...(steps !== undefined ? { steps } : {}),
        ...(activeTabs !== undefined ? { activeTabs } : {}),
        ...(preview !== undefined ? { preview } : {}),
        ...(previewSeq !== undefined ? { previewSeq } : {}),
      }
    }
    default:
      return null
  }
}

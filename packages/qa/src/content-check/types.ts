import type { ViteDevServer } from 'vite'
import type { QaConfig, Severity } from '../types.ts'

export interface ContentIssue {
  rule: string
  file: string
  slideId: string
  locale: string
  path: string
  message: string
  suggestion: string
  severity?: Severity
  bypassRules?: boolean
  details?: Record<string, unknown>
}

export interface ContentCheckOptions {
  cwd?: string
  root?: string
  entry: string
  signal?: AbortSignal
  config?: QaConfig
  ssrSmoke?: boolean
  onServer?: (server: ViteDevServer) => void
}

export interface ContentCheckResult {
  ok: boolean
  entry: string
  deck?: Record<string, any>
  errors: ContentIssue[]
  warnings: ContentIssue[]
}

export const pushIssue = (errors: ContentIssue[], fields: Omit<ContentIssue, 'locale' | 'slideId'> & Partial<ContentIssue>) => {
  errors.push({
    locale: '-',
    slideId: '-',
    ...fields,
  })
}

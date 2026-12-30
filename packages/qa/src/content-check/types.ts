import type { ViteDevServer } from 'vite'
import type { Severity } from '../types.ts'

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
}

export interface ContentCheckOptions {
  cwd?: string
  root?: string
  entry: string
  signal?: AbortSignal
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

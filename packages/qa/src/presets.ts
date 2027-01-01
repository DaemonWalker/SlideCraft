import type { RuleSetting } from './types.ts'

export const strictRules = {
  'console-error': 'error',
  'dom-overflow': 'error',
  'settle-timeout': 'error',
  'slidecraft-warning': 'error',
  'message-key-invalid': 'error',
  'text-clipped': 'error',
  'svg-text-overlap': 'error',
} satisfies Record<string, RuleSetting>

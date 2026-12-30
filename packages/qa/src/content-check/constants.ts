import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const SUPPORTED_LOCALES = ['zh-CN', 'ja', 'en']
export const DECK_THEMES = ['default', 'engineering-blueprint']
export const SLIDE_DENSITIES = ['auto', 'low', 'regular', 'full']

export const REPO_ROOT = fileURLToPath(new URL('../../../..', import.meta.url))
export const DEFAULT_CONTENT_ENTRY = path.join(REPO_ROOT, 'decks/demo/index.ts')
export const DEFAULT_CONTENT_ENTRIES = [
  DEFAULT_CONTENT_ENTRY,
  path.join(REPO_ROOT, 'decks/blueprint/index.ts'),
]

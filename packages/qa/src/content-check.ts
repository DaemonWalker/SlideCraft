export {
  DECK_THEMES,
  DEFAULT_CONTENT_ENTRIES,
  DEFAULT_CONTENT_ENTRY,
  REPO_ROOT,
  SLIDE_DENSITIES,
  SUPPORTED_LOCALES,
} from './content-check/constants.ts'
export { findStaticSlideDensities } from './content-check/static.ts'
export { validateDeckDefinition } from './content-check/rules.ts'
export { createContentCheckServer } from './content-check/server.ts'
export { checkDeckContent, resolveDeckExport } from './content-check/check.ts'
export { formatContentIssue } from './content-check/format.ts'
export type { ContentCheckOptions, ContentCheckResult, ContentIssue } from './content-check/types.ts'

export {
  SUPPORTED_LOCALES,
  DECK_THEMES,
  SLIDE_DENSITIES,
  REPO_ROOT,
  DEFAULT_CONTENT_ENTRY,
  DEFAULT_CONTENT_ENTRIES,
  createContentCheckServer,
  validateDeckDefinition,
  resolveDeckExport,
  checkDeckContent,
  formatContentIssue,
} from './content-check.ts'
export type { ContentIssue, ContentCheckOptions, ContentCheckResult } from './content-check.ts'
export { runContentCommand } from './commands/content.ts'
export type { ContentCommandOptions } from './commands/content.ts'
export { runContentCli } from './content-cli.ts'

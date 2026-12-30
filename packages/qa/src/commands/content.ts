import fs from 'node:fs'
import path from 'node:path'
import { checkDeckContent, formatContentIssue } from '../content-check.ts'
import { runSession } from '../lifecycle.ts'
import type { CommandResult, QaConfig } from '../types.ts'

export function resolveDefaultContentEntries(cwd: string): string[] {
  const resolved = path.resolve(cwd)
  const localDeck = path.join(resolved, 'src/deck/index.ts')
  if (fs.existsSync(localDeck)) return [localDeck]
  const rootIndex = path.join(resolved, 'index.ts')
  if (fs.existsSync(rootIndex) && fs.existsSync(path.join(resolved, 'slides'))) return [rootIndex]
  const repoDemo = path.join(resolved, 'decks/demo/index.ts')
  const repoBlueprint = path.join(resolved, 'decks/blueprint/index.ts')
  if (fs.existsSync(repoDemo) && fs.existsSync(repoBlueprint)) return [repoDemo, repoBlueprint]
  const parentDemo = path.resolve(resolved, '../decks/demo/index.ts')
  const parentBlueprint = path.resolve(resolved, '../decks/blueprint/index.ts')
  if (fs.existsSync(parentDemo) && fs.existsSync(parentBlueprint)) return [parentDemo, parentBlueprint]
  return [localDeck]
}

export interface ContentCommandOptions {
  cwd?: string
  outDir?: string
  entries?: string[]
  config?: QaConfig
  args?: Record<string, unknown>
}

export async function runContentCommand(options: ContentCommandOptions = {}): Promise<CommandResult> {
  const cwd = path.resolve(options.cwd ?? process.cwd())
  const entries = options.entries?.length ? options.entries.map((e) => path.resolve(cwd, e)) : resolveDefaultContentEntries(cwd)
  const outDir = path.resolve(cwd, options.outDir ?? '.slidecraft-qa')

  const result = await runSession(
    { command: 'content', cwd, outDir, config: options.config, args: { ...options.args, entries } },
    async (session) => {
      for (const entry of entries) {
        if (session.signal.aborted) break
        const res = await checkDeckContent({
          entry,
          cwd,
          signal: session.signal,
          onServer: (server) => {
            session.setServer({
              server,
              url: '',
              port: 0,
              rootDir: cwd,
              close: () => server.close(),
            })
          },
        })
        let filteredErrorCount = 0
        for (const issue of res.errors) {
          const added = session.reporter.addIssue({
            severity: issue.severity,
            rule: issue.rule,
            phase: 'content',
            message: `${issue.path}：${issue.message}`,
            file: issue.file,
            path: issue.path,
            suggestion: issue.suggestion,
            slideId: issue.slideId !== '-' ? issue.slideId : undefined,
            pageId: issue.slideId !== '-' ? issue.slideId : undefined,
            locale: issue.locale,
            details: { fieldPath: issue.path, suggestion: issue.suggestion },
          }, issue.bypassRules ? { bypassRules: true } : undefined)
          if (added?.severity === 'error') filteredErrorCount += 1
        }
        const id = res.deck?.id ?? '(unknown)'
        if (filteredErrorCount === 0) {
          console.log(`[slidecraft-qa] content PASS ${entry} (deck=${id}, slides=${res.deck?.slides?.length ?? 0})`)
        } else {
          console.error(`[slidecraft-qa] content FAIL ${entry} (${res.errors.length} 个问题)`)
          for (const issue of res.errors) console.error(formatContentIssue(issue))
        }
      }
    },
  )
  return result
}


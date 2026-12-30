import fs from 'node:fs'
import path from 'node:path'
import { checkDeckContent, formatContentIssue, type ContentIssue } from '../content-check.ts'
import { loadQaConfig } from '../config.ts'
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
        for (const issue of res.errors) {
          session.reporter.addIssue({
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
          })
        }
        if (res.ok) {
          const id = res.deck?.id ?? '(unknown)'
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

export async function runContentCli(argv: string[]): Promise<number> {
  const entries: string[] = []
  let outDir: string | undefined
  let configPath: string | undefined
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--help' || arg === '-h') {
      console.log([
        'SlideCraft 内容检查（@slidecraft/qa content）',
        '',
        '用法：',
        '  slidecraft-qa content [--entry <path> ...] [--out-dir <dir>]',
        '',
        '默认入口：课件项目的 src/deck/index.ts，或仓库 demo 与 blueprint；--entry 可重复。',
      ].join('\n'))
      return 0
    }
    if (arg === '--entry') {
      const value = argv[i + 1]
      if (!value || value.startsWith('--')) {
        console.error('[slidecraft-qa] 参数错误：--entry 需要路径参数')
        return 2
      }
      entries.push(value)
      i += 1
    } else if (arg.startsWith('--entry=')) {
      entries.push(arg.slice('--entry='.length))
    } else if (arg === '--out-dir') {
      outDir = argv[i + 1]
      i += 1
    } else if (arg.startsWith('--out-dir=')) {
      outDir = arg.slice('--out-dir='.length)
    } else if (arg === '--config') {
      configPath = argv[i + 1]
      i += 1
    } else if (arg.startsWith('--config=')) {
      configPath = arg.slice('--config='.length)
    } else {
      console.error(`[slidecraft-qa] 未知参数：${arg}`)
      return 2
    }
  }
  let config: QaConfig = {}
  try {
    config = (await loadQaConfig({ cwd: process.cwd(), configFile: configPath })).config
  } catch (error) {
    console.error(`[slidecraft-qa] 配置加载失败：${error instanceof Error ? error.message : String(error)}`)
    return 1
  }
  const result = await runContentCommand({ entries, outDir, config })
  return result.exitCode
}

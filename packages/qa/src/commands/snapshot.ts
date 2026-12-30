import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import path from 'node:path'
import { runSession } from '../lifecycle.ts'
import { resolveDefaultContentEntries } from './content.ts'
import {
  DEFAULT_SNAPSHOT_FILE,
  buildSnapshotData,
  diffSnapshots,
  findMatchingAllowRule,
  loadDeckForSnapshot,
  summarizeValue,
  type DeckSnapshotFile,
} from '../snapshot.ts'
import type { CommandResult, QaConfig } from '../types.ts'

export interface SnapshotCommandOptions {
  cwd?: string
  outDir?: string
  config?: QaConfig
  file?: string
  entry?: string
  allowChanges?: string[]
  update?: boolean
}

const resolveSnapshotInputs = (options: SnapshotCommandOptions, command: string) => {
  const cwd = path.resolve(options.cwd ?? process.cwd())
  const outDir = path.resolve(cwd, options.outDir ?? '.slidecraft-qa')
  const config = options.config ?? {}
  const snapshotFile = path.resolve(cwd, options.file ?? config.snapshot?.file ?? DEFAULT_SNAPSHOT_FILE)
  const explicitEntry = options.entry ?? config.snapshot?.entry
  const entry = explicitEntry
    ? path.resolve(cwd, explicitEntry)
    : (() => {
        const defaults = resolveDefaultContentEntries(cwd)
        return defaults.length === 1 ? defaults[0] : undefined
      })()
  return { cwd, outDir, config, snapshotFile, entry, command }
}

const ruleForDiff = (diffPath: string): string => {
  if (diffPath === 'slideIds') return 'snapshot-slide-order-changed'
  if (diffPath.startsWith('components.')) return 'snapshot-component-changed'
  if (diffPath === 'messages' || diffPath.startsWith('messages.')) return 'snapshot-messages-changed'
  if (diffPath === 'deck' || diffPath.startsWith('deck.')) return 'snapshot-meta-changed'
  return 'snapshot-content-changed'
}

export async function runSnapshotCommand(options: SnapshotCommandOptions = {}): Promise<CommandResult> {
  const { cwd, outDir, config, snapshotFile, entry } = resolveSnapshotInputs(options, 'snapshot')
  return runSession(
    {
      command: 'snapshot',
      cwd,
      outDir,
      config,
      args: { file: snapshotFile, entry, update: Boolean(options.update) },
    },
    async (session) => {
      if (!entry) {
        session.reporter.addIssue({
          rule: 'snapshot-entry-ambiguous',
          phase: 'snapshot',
          message: '无法唯一确定课件入口，请用 --entry <path> 或 config.snapshot.entry 指定单个课件入口。',
        }, { bypassRules: true })
        return
      }
      const loaded = await loadDeckForSnapshot({
        entry,
        cwd,
        onServer: (server, port, closeServer) => {
          session.setServer({
            server,
            url: `http://127.0.0.1:${port}/`,
            port,
            rootDir: cwd,
            close: closeServer,
          })
        },
      })
      try {
        if (session.signal.aborted) return
        const effectiveAllow = [...new Set([
          ...(loaded.deck ? (config.snapshot?.allowChanges ?? []) : []),
          ...(options.allowChanges ?? []),
        ])]
        const snapshot = buildSnapshotData({
          deck: loaded.deck,
          entry,
          cwd,
          allowChanges: effectiveAllow,
        })
        if (session.signal.aborted) return
        await fs.mkdir(path.dirname(snapshotFile), { recursive: true })
        if (session.signal.aborted) return
        await fs.writeFile(snapshotFile, JSON.stringify(snapshot, null, 2) + '\n', 'utf8')
        session.reporter.locales = snapshot.deck.locales ?? [snapshot.deck.defaultLocale]
        session.reporter.setMeta({
          details: {
            ...(session.reporter.meta.details ?? {}),
            snapshot: {
              file: snapshotFile,
              slideCount: snapshot.slideIds.length,
              slideIds: snapshot.slideIds,
              allowChanges: snapshot.allowChanges,
              written: true,
              mode: 'snapshot',
            },
          },
        })
        session.reporter.addIssue({
          severity: 'info',
          rule: 'snapshot-written',
          phase: 'snapshot',
          message: `已写入课件内容与页序快照：${snapshotFile}（${snapshot.slideIds.length} 页）。`,
          file: snapshotFile,
        })
      } finally {
        await loaded.closeServer()
      }
    },
  )
}

export async function runVerifySnapshotCommand(options: SnapshotCommandOptions = {}): Promise<CommandResult> {
  const { cwd, outDir, config, snapshotFile, entry } = resolveSnapshotInputs(options, 'verify-snapshot')
  return runSession(
    {
      command: 'verify-snapshot',
      cwd,
      outDir,
      config,
      args: { file: snapshotFile, entry },
    },
    async (session) => {
      session.reporter.setMeta({
        details: {
          ...(session.reporter.meta.details ?? {}),
          snapshot: { file: snapshotFile, mode: 'verify-snapshot', written: false },
        },
      })
      if (!fsSync.existsSync(snapshotFile)) {
        session.reporter.addIssue({
          rule: 'snapshot-file-missing',
          phase: 'snapshot',
          message: `快照文件不存在：${snapshotFile}（请先显式运行 slidecraft-qa snapshot 创建基线快照）。`,
          file: snapshotFile,
        }, { bypassRules: true })
        return
      }
      if (!entry) {
        session.reporter.addIssue({
          rule: 'snapshot-entry-ambiguous',
          phase: 'snapshot',
          message: '无法唯一确定课件入口，请用 --entry <path> 或 config.snapshot.entry 指定单个课件入口。',
        }, { bypassRules: true })
        return
      }

      let baseline: DeckSnapshotFile
      try {
        baseline = JSON.parse(await fs.readFile(snapshotFile, 'utf8')) as DeckSnapshotFile
        if (baseline?.version !== 1 || !Array.isArray(baseline.slideIds) || !baseline.content) throw new Error('快照 JSON 格式无效')
      } catch (error) {
        session.reporter.addIssue({
          rule: 'snapshot-file-invalid',
          phase: 'snapshot',
          message: `快照文件无法读取或格式无效：${error instanceof Error ? error.message : String(error)}`,
          file: snapshotFile,
        }, { bypassRules: true })
        return
      }

      const loaded = await loadDeckForSnapshot({
        entry,
        cwd,
        onServer: (server, port, closeServer) => {
          session.setServer({
            server,
            url: `http://127.0.0.1:${port}/`,
            port,
            rootDir: cwd,
            close: closeServer,
          })
        },
      })
      try {
        const effectiveAllow = [...new Set([
          ...(baseline.allowChanges ?? []),
          ...(config.snapshot?.allowChanges ?? []),
          ...(options.allowChanges ?? []),
        ])]
        const current = buildSnapshotData({
          deck: loaded.deck,
          entry,
          cwd,
          allowChanges: effectiveAllow,
        })
        const diffs = diffSnapshots(baseline, current)
        let allowedCount = 0
        let disallowedCount = 0

        for (const diff of diffs) {
          const matchedRule = findMatchingAllowRule(effectiveAllow, diff.path)
          if (matchedRule) {
            allowedCount += 1
            session.reporter.addIssue({
              severity: 'info',
              rule: 'snapshot-allowed-change',
              phase: 'snapshot',
              message: `allowChanges（${matchedRule}）允许范围内的变更：${diff.path}（${summarizeValue(diff.before)} → ${summarizeValue(diff.after)}）。`,
              file: snapshotFile,
              path: diff.path,
              slideId: diff.slideId,
              details: { diffKind: diff.diffKind, before: diff.before ?? null, after: diff.after ?? null, allowRule: matchedRule },
            })
          } else {
            disallowedCount += 1
            session.reporter.addIssue({
              severity: 'error',
              rule: ruleForDiff(diff.path),
              phase: 'snapshot',
              message: `保真校验发现未允许的差异：${diff.path} 从 ${summarizeValue(diff.before)} 变为 ${summarizeValue(diff.after)}（如为预期文案/结构改动请更新快照，若不在允许清单请还原）。`,
              file: snapshotFile,
              path: diff.path,
              slideId: diff.slideId,
              details: { diffKind: diff.diffKind, before: diff.before ?? null, after: diff.after ?? null },
            })
          }
        }

        session.reporter.locales = current.deck.locales ?? [current.deck.defaultLocale]
        session.reporter.setMeta({
          details: {
            ...(session.reporter.meta.details ?? {}),
            snapshot: {
              file: snapshotFile,
              mode: 'verify-snapshot',
              written: false,
              allowChanges: effectiveAllow,
              totalDiffs: diffs.length,
              allowedDiffs: allowedCount,
              disallowedDiffs: disallowedCount,
            },
          },
        })
      } finally {
        await loaded.closeServer()
      }
    },
  )
}

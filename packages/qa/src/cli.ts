import path from 'node:path'
import { loadQaConfig } from './config.ts'
import { QaReporter } from './reporter.ts'
import { runContentCommand } from './commands/content.ts'
import { runVisualCommand } from './commands/visual.ts'
import { runSmokeCommand } from './commands/smoke.ts'
import { runOfflineCommand } from './commands/offline.ts'
import { runSheetsCommand } from './commands/sheets.ts'
import { runProbesCommand } from './commands/probes.ts'
import { runSnapshotCommand, runVerifySnapshotCommand } from './commands/snapshot.ts'
import type { QaConfig } from './types.ts'

const HELP_TEXT = `SlideCraft QA CLI（@slidecraft/qa，仅在 Node.js 中运行）

用法：
  slidecraft-qa <command> [options]

命令：
  content          静态与模块图内容检查（Vite ssrLoadModule）
  visual           画布截图、溢出/异常/图片检查（含 reduced-motion；配置启用时可跑 typography 与 probes）
  smoke            框架交互冒烟（键盘/Hash、弹层、全屏、小视口、语言菜单、图片预览、触屏滑动）
  offline          file:// + offline:true 断网检查构建产物（零 TCP 监听）
  sheets           把已有或先生成的 visual 单页 PNG 拼成缩略网格并输出 sheets.json（不自动跑 visual 除非无缓存或 --run-visual）
  probes           自定义选择器测量与 JSON 基线容差比较（仅 --update-baseline 改写基线）
  snapshot         写出解析后 deck 的 content/messages/页序/组件引用快照（写文件）
  verify-snapshot  对比当前 deck 与快照（绝不写快照；allowChanges 内差异仅记 info）

通用参数：
  --out-dir <dir>         报告与截图输出目录（默认 <cwd>/.slidecraft-qa）
  --config <path>         指定 slidecraft.qa.config.ts 路径
  --help, -h              显示帮助

content / snapshot 参数：
  --entry <path>          课件入口文件（content 可重复；snapshot 只接受单个）
  --file <path>           snapshot / verify-snapshot 快照文件路径（默认 config.snapshot.file 或 qa-snapshot.json）
  --allow <paths>         snapshot / verify-snapshot 允许的 dot-path 模式（逗号分隔或可重复，支持 * 与 **）
  --update                仅 snapshot 命令可用的显式写入标记（snapshot 本身即写快照）

visual / smoke / probes 参数：
  --root <dir>            Vite root 目录（默认自动识别 cwd 或 cwd/app）
  --vite-config <path>    指定 Vite 配置文件
  --base-url <url>        复用已运行的外部服务（先验证可达，绝不关闭外部服务，不自动 fallback）
  --edge-path <path>      Edge 可执行文件路径（也可用环境变量 SLIDECRAFT_EDGE_PATH）
  --headed                使用有头浏览器（默认 headless）
  --query <string>        附加到页面 URL 的查询参数（例如 "?deck=blueprint"）
  --settle-timeout <ms>   页面 settle 预算（毫秒，需 > 0；visual/smoke/offline/probes 生效；smoke 只改等待预算，不发 settle-timeout 规则）
  visual 专属：
  --slides <list>         只检查指定页码（如 1,3-5）
  --locales <list>        只检查指定语言（如 zh-CN,en）
  --no-reduced-motion     跳过 reduced-motion pass
  --typography / --no-typography  临时开启/关闭 typography pass（覆盖 config.typography.enabled）
  --probes / --no-probes  开启/跳过 visual 中已配置的 probes 比较（--probes 只在 config.probes 非空时生效，不会凭空开启空配置）
  --interaction-states / --no-interaction-states  开启/关闭交互态巡检（仅 visual 有效，覆盖 config.interactionStates；默认 false；截图写 screenshots/interaction/）

probes / visual 基线参数：
  --update-baseline       显式更新 JSON 测量基线（仅 probes / visual 可用；普通比较绝不改写）
  --baseline-file <path>  覆盖 config.baselineFile 或默认 qa-baseline.json
  --tolerance <px>        像素容差（默认 config.probeTolerancePx 或 2）

sheets 参数：
  --from-dir <dir>        直接读取已有 PNG 目录（不自动重开浏览器；目录无图时报错）
  --run-visual            先运行 visual 再拼图
  --no-visual-fallback    默认截图目录无图时不自动先跑 visual，直接报错
  --columns <n>           每行缩略图列数（1..8 整数，默认 3）
  --rows <n>              每页行数（1..8 整数，默认 2，即 3×2 六宫格）
  --per-sheet <n>         每张拼图最多页数（1..columns×rows 整数，默认 columns×rows）
  --thumb-width <px>      单格缩略图宽度（默认 640，16:9 高度自动换算）
  --format jpeg|png       拼图输出格式（默认 jpeg，质量 quality=82）
  --quality <1-100>       JPEG 质量
  --slides / --locales    只纳入指定页码或语言

offline 参数：
  --html <path>           单文件 HTML 路径（默认 <cwd>/dist/index.html）
  --slides <list> / --locales <list> / --query <string>

退出码：0 通过；1 检查失败、配置错误或运行异常；2 参数错误（预检/配置失败也会写本轮失败报告覆盖 report.json）。
`

interface ParsedArgs {
  command?: string
  help?: boolean
  entry: string[]
  root?: string
  viteConfig?: string
  baseUrl?: string
  edgePath?: string
  headed?: boolean
  query?: string
  slides?: string
  locales?: string
  reducedMotion?: boolean
  typography?: boolean
  probes?: boolean
  interactionStates?: boolean
  updateBaseline?: boolean
  update?: boolean
  baselineFile?: string
  tolerancePx?: number
  fromDir?: string
  columns?: number
  rows?: number
  perSheet?: number
  thumbWidth?: number
  format?: 'jpeg' | 'png'
  quality?: number
  runVisual?: boolean
  noVisualFallback?: boolean
  groupByLocale?: boolean
  allow: string[]
  file?: string
  outDir?: string
  configPath?: string
  htmlPath?: string
  settleTimeoutMs?: number
  flags: Set<string>
}

const COMMON_FLAGS = ['--out-dir', '--config']

const COMMAND_ALLOWED_FLAGS: Record<string, ReadonlySet<string>> = {
  content: new Set([...COMMON_FLAGS, '--entry']),
  visual: new Set([
    ...COMMON_FLAGS, '--root', '--vite-config', '--base-url', '--edge-path', '--headed', '--query',
    '--slides', '--locales', '--no-reduced-motion', '--reduced-motion',
    '--typography', '--no-typography', '--probes', '--no-probes',
    '--interaction-states', '--no-interaction-states',
    '--update-baseline', '--baseline-file', '--tolerance', '--settle-timeout',
  ]),
  smoke: new Set([
    ...COMMON_FLAGS, '--root', '--vite-config', '--base-url', '--edge-path', '--headed', '--query', '--settle-timeout',
  ]),
  offline: new Set([
    ...COMMON_FLAGS, '--html', '--query', '--headed', '--edge-path', '--slides', '--locales', '--settle-timeout',
  ]),
  sheets: new Set([
    ...COMMON_FLAGS, '--from-dir', '--columns', '--rows', '--per-sheet', '--thumb-width', '--format', '--quality',
    '--slides', '--locales', '--locale-group', '--no-locale-group', '--run-visual', '--no-visual-fallback',
    '--root', '--vite-config', '--base-url', '--query', '--headed', '--edge-path',
  ]),
  probes: new Set([
    ...COMMON_FLAGS, '--root', '--vite-config', '--base-url', '--query', '--headed', '--edge-path',
    '--slides', '--locales', '--update-baseline', '--baseline-file', '--tolerance', '--settle-timeout',
  ]),
  snapshot: new Set([...COMMON_FLAGS, '--entry', '--file', '--allow', '--update']),
  'verify-snapshot': new Set([...COMMON_FLAGS, '--entry', '--file', '--allow']),
}

export function validateSlidesListSyntax(value: string): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return '--slides 不能为空。'
  const parts = value.split(',')
  for (const rawPart of parts) {
    const part = rawPart.trim()
    const match = part.match(/^(\d+)(?:-(\d+))?$/)
    if (!match) return `--slides 格式非法（无效段 "${rawPart}"，应为正整数或 A-B 闭区间）：${value}`
    const start = Number(match[1])
    const end = match[2] !== undefined ? Number(match[2]) : start
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || end < start) {
      return `--slides 页码或区间非法（需正整数且起始页 <= 结束页）："${part}"`
    }
  }
  return undefined
}

function parseNumberFlag(flag: string, value: string): number {
  const n = Number(value)
  if (!Number.isFinite(n)) throw new Error(`${flag} 需要有限数字，收到：${value}`)
  return n
}

function parseArgs(argv: string[]): ParsedArgs {
  const result: ParsedArgs = { entry: [], allow: [], flags: new Set() }
  const commands = new Set(['content', 'visual', 'smoke', 'offline', 'sheets', 'probes', 'snapshot', 'verify-snapshot'])
  const booleanFlags = new Set([
    '--headed', '--no-reduced-motion', '--reduced-motion',
    '--typography', '--no-typography', '--probes', '--no-probes',
    '--interaction-states', '--no-interaction-states',
    '--update-baseline', '--update', '--run-visual', '--no-visual-fallback',
    '--locale-group', '--no-locale-group',
  ])
  const takeValue = (flag: string, inline: string | undefined, i: number) => {
    if (inline !== undefined) {
      if (!inline) throw new Error(`${flag} 的值不能为空`)
      return { value: inline, next: i }
    }
    const nextVal = argv[i + 1]
    if (!nextVal || nextVal.startsWith('--')) throw new Error(`${flag} 需要一个参数值`)
    return { value: nextVal, next: i + 1 }
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (!result.command && commands.has(arg)) {
      result.command = arg
      continue
    }
    if (arg === '--help' || arg === '-h') {
      result.help = true
      continue
    }
    if (booleanFlags.has(arg)) {
      result.flags.add(arg)
      switch (arg) {
        case '--headed': result.headed = true; break
        case '--no-reduced-motion': result.reducedMotion = false; break
        case '--reduced-motion': result.reducedMotion = true; break
        case '--typography': result.typography = true; break
        case '--no-typography': result.typography = false; break
        case '--probes': result.probes = true; break
        case '--no-probes': result.probes = false; break
        case '--interaction-states': result.interactionStates = true; break
        case '--no-interaction-states': result.interactionStates = false; break
        case '--update-baseline': result.updateBaseline = true; break
        case '--update': result.update = true; break
        case '--run-visual': result.runVisual = true; break
        case '--no-visual-fallback': result.noVisualFallback = true; break
        case '--locale-group': result.groupByLocale = true; break
        case '--no-locale-group': result.groupByLocale = false; break
      }
      continue
    }
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=')
      const flag = eq >= 0 ? arg.slice(0, eq) : arg
      const inline = eq >= 0 ? arg.slice(eq + 1) : undefined
      const { value, next } = takeValue(flag, inline, i)
      i = next
      result.flags.add(flag)
      switch (flag) {
        case '--entry': result.entry.push(value); break
        case '--root': result.root = value; break
        case '--vite-config': result.viteConfig = value; break
        case '--base-url': result.baseUrl = value; break
        case '--edge-path': result.edgePath = value; break
        case '--query': result.query = value; break
        case '--slides': result.slides = value; break
        case '--locales': result.locales = value; break
        case '--out-dir': result.outDir = value; break
        case '--config': result.configPath = value; break
        case '--html': result.htmlPath = value; break
        case '--settle-timeout': result.settleTimeoutMs = parseNumberFlag(flag, value); break
        case '--baseline-file': result.baselineFile = value; break
        case '--tolerance': result.tolerancePx = parseNumberFlag(flag, value); break
        case '--from-dir': result.fromDir = value; break
        case '--columns': result.columns = parseNumberFlag(flag, value); break
        case '--rows': result.rows = parseNumberFlag(flag, value); break
        case '--per-sheet': result.perSheet = parseNumberFlag(flag, value); break
        case '--thumb-width': result.thumbWidth = parseNumberFlag(flag, value); break
        case '--format':
          if (value !== 'jpeg' && value !== 'png') throw new Error('--format 只能是 jpeg 或 png')
          result.format = value
          break
        case '--quality': result.quality = parseNumberFlag(flag, value); break
        case '--allow':
          result.allow.push(...value.split(',').map((s) => s.trim()).filter(Boolean))
          break
        case '--file': result.file = value; break
        default: throw new Error(`未知参数：${flag}`)
      }
      continue
    }
    throw new Error(`无法识别的位置参数：${arg}`)
  }
  return result
}

const KNOWN_COMMAND_SET = new Set(Object.keys(COMMAND_ALLOWED_FLAGS))

export interface CliFailurePreScan {
  outDir: string
  command: string
  validCommand: boolean
  rawCommandToken?: string
}

export function preScanCliArgv(argv: string[], cwd = process.cwd()): CliFailurePreScan {
  let scannedOutDir: string | undefined
  let rawCommandToken: string | undefined
  let knownCommand: string | undefined
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--out-dir') {
      const next = argv[i + 1]
      if (next && !next.startsWith('--')) {
        scannedOutDir = next
        i += 1
      } else {
        scannedOutDir = undefined
      }
      continue
    }
    if (arg.startsWith('--out-dir=')) {
      const value = arg.slice('--out-dir='.length)
      scannedOutDir = value && !value.startsWith('--') ? value : undefined
      continue
    }
    if (arg === '--config') {
      const next = argv[i + 1]
      if (next && !next.startsWith('--')) i += 1
      continue
    }
    if (arg.startsWith('--config=')) continue
    if (arg.startsWith('-')) continue
    if (!rawCommandToken) rawCommandToken = arg
    if (!knownCommand && KNOWN_COMMAND_SET.has(arg)) knownCommand = arg
  }
  const validCommand = Boolean(knownCommand)
  return {
    outDir: path.resolve(cwd, scannedOutDir ?? '.slidecraft-qa'),
    command: knownCommand ?? 'cli',
    validCommand,
    ...(rawCommandToken !== undefined ? { rawCommandToken } : {}),
  }
}

function allowedFlagsHint(command: string | undefined): { suggestion: string; allowedFlags?: string[] } {
  if (command && COMMAND_ALLOWED_FLAGS[command]) {
    const allowedFlags = [...COMMAND_ALLOWED_FLAGS[command]]
    return {
      allowedFlags,
      suggestion: `命令 ${command} 允许的 flag：${[...allowedFlags, '--help', '-h'].join('、')}。请修正参数后重跑，或运行 slidecraft-qa --help 查看用法。`,
    }
  }
  return {
    suggestion: `请先指定合法子命令（${Object.keys(COMMAND_ALLOWED_FLAGS).join('、')}）并查看对应允许 flag；运行 slidecraft-qa --help 查看完整参数说明。`,
  }
}

function validateParsedArgs(parsed: ParsedArgs): string | undefined {
  if (!parsed.command) return '缺少子命令。'
  if (parsed.update && parsed.command !== 'snapshot') {
    return `--update 仅用于 snapshot 命令；${parsed.command} 不支持该参数。`
  }
  if (parsed.updateBaseline && parsed.command !== 'probes' && parsed.command !== 'visual') {
    return `--update-baseline 仅用于 probes 或 visual，${parsed.command} 绝不会改写基线。`
  }
  if ((parsed.command === 'snapshot' || parsed.command === 'verify-snapshot') && parsed.entry.length > 1) {
    return `${parsed.command} 只接受单个 --entry。`
  }

  const allowedFlags = COMMAND_ALLOWED_FLAGS[parsed.command]
  if (allowedFlags) {
    for (const flag of parsed.flags) {
      if (!allowedFlags.has(flag)) return `命令 ${parsed.command} 不支持参数 ${flag}。`
    }
  }

  const slidesError = parsed.slides !== undefined ? validateSlidesListSyntax(parsed.slides) : undefined
  if (slidesError) return slidesError

  for (const [label, value] of [['--columns', parsed.columns], ['--rows', parsed.rows]] as const) {
    if (value !== undefined && (!Number.isInteger(value) || value < 1 || value > 8)) {
      return `${label} 必须是 1..8 的整数，收到：${value}`
    }
  }
  const effectiveColumns = parsed.columns ?? 3
  const effectiveRows = parsed.rows ?? 2
  if (parsed.perSheet !== undefined && (!Number.isInteger(parsed.perSheet) || parsed.perSheet < 1 || parsed.perSheet > effectiveColumns * effectiveRows)) {
    return `--per-sheet 必须是 1..${effectiveColumns * effectiveRows} 的整数（不超过 columns×rows），收到：${parsed.perSheet}`
  }
  if (parsed.thumbWidth !== undefined && (!Number.isInteger(parsed.thumbWidth) || parsed.thumbWidth < 160 || parsed.thumbWidth > 1920)) {
    return `--thumb-width 必须是 160..1920 的整数，收到：${parsed.thumbWidth}`
  }
  if (parsed.quality !== undefined && (!Number.isFinite(parsed.quality) || parsed.quality < 1 || parsed.quality > 100)) {
    return `--quality 必须在 1..100 之间，收到：${parsed.quality}`
  }
  if (parsed.tolerancePx !== undefined && (!Number.isFinite(parsed.tolerancePx) || parsed.tolerancePx < 0)) {
    return `--tolerance 必须是非负有限数字，收到：${parsed.tolerancePx}`
  }
  if (parsed.settleTimeoutMs !== undefined && (!Number.isFinite(parsed.settleTimeoutMs) || parsed.settleTimeoutMs <= 0)) {
    return `--settle-timeout 必须是 > 0 的有限数字，收到：${parsed.settleTimeoutMs}`
  }
  return undefined
}

async function writeCliFailureReport(args: {
  argv: string[]
  outDir: string
  command: string
  validCommand: boolean
  rawCommandToken?: string
  startedAtMs: number
  exitCode: number
  rule: 'cli-args-invalid' | 'qa-config-invalid'
  originalError: string
  suggestion: string
  details?: Record<string, unknown>
}): Promise<number> {
  try {
    const reporter = new QaReporter({
      command: args.command,
      outDir: args.outDir,
      args: { argv: [...args.argv] },
      options: { outDir: args.outDir },
      writeCommandReport: args.validCommand,
    })
    reporter.startedAtMs = args.startedAtMs
    reporter.phase = args.validCommand ? args.command : 'cli'
    reporter.setMeta({
      details: {
        failureStage: args.rule === 'cli-args-invalid' ? 'cli-precheck' : 'config-load',
        exitCode: args.exitCode,
        ...(args.validCommand ? {} : { unrecognizedCommand: args.rawCommandToken ?? null }),
        ...args.details,
      },
    })
    reporter.addIssue({
      severity: 'error',
      rule: args.rule,
      phase: reporter.phase,
      message: args.originalError,
      suggestion: args.suggestion,
      details: { originalError: args.originalError, ...args.details },
    }, { bypassRules: true })
    const report = reporter.buildReport()
    const reportPath = await reporter.write(report)
    console.error(`[slidecraft-qa] 本轮失败报告已覆盖写入：${reportPath}（ok=${report.ok}, runId=${report.runId}）`)
  } catch (writeError) {
    console.error(`[slidecraft-qa] 失败报告写入异常（仍按原退出码返回）：${writeError instanceof Error ? writeError.message : String(writeError)}`)
  }
  return args.exitCode
}

export async function runCli(argv: string[] = process.argv.slice(2)): Promise<number> {
  const startedAtMs = Date.now()
  const cwd = process.cwd()
  const preScan = preScanCliArgv(argv, cwd)
  let parsed: ParsedArgs
  try {
    parsed = parseArgs(argv)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error(`[slidecraft-qa] 参数错误：${message}`)
    console.error('运行 slidecraft-qa --help 查看用法。')
    const { suggestion, allowedFlags } = allowedFlagsHint(preScan.validCommand ? preScan.command : undefined)
    return writeCliFailureReport({
      argv,
      outDir: preScan.outDir,
      command: preScan.command,
      validCommand: preScan.validCommand,
      rawCommandToken: preScan.rawCommandToken,
      startedAtMs,
      exitCode: 2,
      rule: 'cli-args-invalid',
      originalError: message,
      suggestion,
      details: { ...(allowedFlags ? { allowedFlags } : {}) },
    })
  }

  if (parsed.help || !parsed.command) {
    console.log(HELP_TEXT)
    return parsed.help ? 0 : 1
  }

  const precheckError = validateParsedArgs(parsed)
  if (precheckError) {
    console.error(`[slidecraft-qa] 参数错误：${precheckError}`)
    const { suggestion, allowedFlags } = allowedFlagsHint(parsed.command)
    const outDir = parsed.outDir && !parsed.outDir.startsWith('--') ? path.resolve(cwd, parsed.outDir) : preScan.outDir
    return writeCliFailureReport({
      argv,
      outDir,
      command: parsed.command,
      validCommand: true,
      rawCommandToken: preScan.rawCommandToken,
      startedAtMs,
      exitCode: 2,
      rule: 'cli-args-invalid',
      originalError: precheckError,
      suggestion,
      details: { ...(allowedFlags ? { allowedFlags } : {}) },
    })
  }

  let config: QaConfig = {}
  try {
    config = (await loadQaConfig({ cwd, configFile: parsed.configPath })).config
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error(`[slidecraft-qa] QA 配置加载失败：${message}`)
    const outDir = parsed.outDir ? path.resolve(cwd, parsed.outDir) : preScan.outDir
    return writeCliFailureReport({
      argv,
      outDir,
      command: parsed.command,
      validCommand: true,
      startedAtMs,
      exitCode: 1,
      rule: 'qa-config-invalid',
      originalError: message,
      suggestion: '检查 --config 指定的 QA 配置文件是否存在、可加载且字段符合 schema（locales/rules 规则名与取值/settleTimeoutMs 等），或运行 slidecraft-qa --help 查看用法。',
      details: { configPath: parsed.configPath ?? null },
    })
  }

  switch (parsed.command) {
    case 'content': {
      const result = await runContentCommand({ cwd, entries: parsed.entry, outDir: parsed.outDir, config })
      return result.exitCode
    }
    case 'visual': {
      const result = await runVisualCommand({
        cwd,
        outDir: parsed.outDir,
        config,
        root: parsed.root,
        viteConfigFile: parsed.viteConfig,
        baseUrl: parsed.baseUrl,
        query: parsed.query,
        headed: parsed.headed,
        edgePath: parsed.edgePath,
        slides: parsed.slides,
        locales: parsed.locales,
        reducedMotion: parsed.reducedMotion,
        typography: parsed.typography,
        probes: parsed.probes,
        interactionStates: parsed.interactionStates,
        updateBaseline: parsed.updateBaseline,
        baselineFile: parsed.baselineFile,
        tolerancePx: parsed.tolerancePx,
        settleTimeoutMs: parsed.settleTimeoutMs,
      })
      return result.exitCode
    }
    case 'smoke': {
      const result = await runSmokeCommand({
        cwd,
        outDir: parsed.outDir,
        config,
        root: parsed.root,
        viteConfigFile: parsed.viteConfig,
        baseUrl: parsed.baseUrl,
        query: parsed.query,
        headed: parsed.headed,
        edgePath: parsed.edgePath,
        settleTimeoutMs: parsed.settleTimeoutMs,
      })
      return result.exitCode
    }
    case 'offline': {
      const result = await runOfflineCommand({
        cwd,
        outDir: parsed.outDir,
        config,
        htmlPath: parsed.htmlPath,
        query: parsed.query,
        headed: parsed.headed,
        edgePath: parsed.edgePath,
        slides: parsed.slides,
        locales: parsed.locales,
        settleTimeoutMs: parsed.settleTimeoutMs,
      })
      return result.exitCode
    }
    case 'sheets': {
      const result = await runSheetsCommand({
        cwd,
        outDir: parsed.outDir,
        config,
        fromDir: parsed.fromDir,
        columns: parsed.columns,
        rows: parsed.rows,
        perSheet: parsed.perSheet,
        thumbWidth: parsed.thumbWidth,
        format: parsed.format,
        quality: parsed.quality,
        slides: parsed.slides,
        locales: parsed.locales,
        groupByLocale: parsed.groupByLocale,
        runVisual: parsed.runVisual,
        noVisualFallback: parsed.noVisualFallback,
        root: parsed.root,
        viteConfigFile: parsed.viteConfig,
        baseUrl: parsed.baseUrl,
        query: parsed.query,
        headed: parsed.headed,
        edgePath: parsed.edgePath,
      })
      return result.exitCode
    }
    case 'probes': {
      const result = await runProbesCommand({
        cwd,
        outDir: parsed.outDir,
        config,
        root: parsed.root,
        viteConfigFile: parsed.viteConfig,
        baseUrl: parsed.baseUrl,
        query: parsed.query,
        headed: parsed.headed,
        edgePath: parsed.edgePath,
        slides: parsed.slides,
        locales: parsed.locales,
        updateBaseline: parsed.updateBaseline,
        baselineFile: parsed.baselineFile,
        tolerancePx: parsed.tolerancePx,
        settleTimeoutMs: parsed.settleTimeoutMs,
      })
      return result.exitCode
    }
    case 'snapshot': {
      const result = await runSnapshotCommand({
        cwd,
        outDir: parsed.outDir,
        config,
        file: parsed.file,
        entry: parsed.entry[0],
        allowChanges: parsed.allow,
        update: parsed.update,
      })
      return result.exitCode
    }
    case 'verify-snapshot': {
      const result = await runVerifySnapshotCommand({
        cwd,
        outDir: parsed.outDir,
        config,
        file: parsed.file,
        entry: parsed.entry[0],
        allowChanges: parsed.allow,
      })
      return result.exitCode
    }
    default: {
      const message = `未支持命令：${parsed.command}（目录：${path.resolve(cwd)}）`
      console.error(`[slidecraft-qa] ${message}`)
      return writeCliFailureReport({
        argv,
        outDir: parsed.outDir ? path.resolve(cwd, parsed.outDir) : preScan.outDir,
        command: 'cli',
        validCommand: false,
        rawCommandToken: parsed.command,
        startedAtMs,
        exitCode: 2,
        rule: 'cli-args-invalid',
        originalError: message,
        suggestion: allowedFlagsHint(undefined).suggestion,
      })
    }
  }
}

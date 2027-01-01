import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import type { OverlayOptions } from 'sharp'
import { runSession } from '../lifecycle.ts'
import { validateQaConfig } from '../config.ts'
import { resolveTargetSlides } from '../deck-info.ts'
import { runVisualCommand } from './visual.ts'
import type { CommandResult, QaConfig } from '../types.ts'

export interface SheetsOptions {
  cwd?: string
  outDir?: string
  config?: QaConfig
  fromDir?: string
  columns?: number
  rows?: number
  perSheet?: number
  thumbWidth?: number
  format?: 'jpeg' | 'png'
  quality?: number
  slides?: string[] | string
  locales?: string[] | string
  groupByLocale?: boolean
  runVisual?: boolean
  noVisualFallback?: boolean
  root?: string
  configFile?: string
  viteConfigFile?: string
  baseUrl?: string
  query?: string
  headed?: boolean
  edgePath?: string
}

export interface SheetPageRef {
  pageIndex: number
  pageId: string
  locale: string
  screenshot: string
  file: string
}

export interface SheetManifestItem {
  index: number
  file: string
  absolutePath: string
  locale: string
  width: number
  height: number
  pages: SheetPageRef[]
}

export interface SheetsManifest {
  version: 1
  generatedAt: string
  sourceDir: string
  columns: number
  rows: number
  perSheet: number
  thumbWidth: number
  thumbHeight: number
  format: 'jpeg' | 'png'
  groupByLocale: boolean
  sheets: SheetManifestItem[]
}

interface DiscoveredImage extends SheetPageRef {
  sortIndex: number
}

const safeFilePart = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, '_')

const escapeXml = (value: string) => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&apos;')

async function listPngFiles(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => [])
  return entries
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.png'))
    .map((entry) => path.join(dir, entry.name))
    .sort((a, b) => path.basename(a).localeCompare(path.basename(b), 'en', { numeric: true }))
}

async function readVisualReportMeta(reportDirs: string[]): Promise<Map<string, { pageId: string; pageIndex: number; locale: string }>> {
  const map = new Map<string, { pageId: string; pageIndex: number; locale: string }>()
  for (const dir of reportDirs) {
    for (const name of ['visual-report.json', 'report.json']) {
      const file = path.join(dir, name)
      try {
        const report = JSON.parse(await fs.readFile(file, 'utf8'))
        if (report?.command !== 'visual' || !Array.isArray(report.pages)) continue
        for (const page of report.pages) {
          if (page?.phase !== 'visual' || typeof page.screenshot !== 'string') continue
          const abs = path.resolve(dir, page.screenshot)
          map.set(path.basename(abs), { pageId: String(page.pageId ?? page.slideId ?? ''), pageIndex: Number(page.pageIndex), locale: String(page.locale ?? 'unknown') })
        }
        if (map.size) return map
      } catch {
        // try next candidate
      }
    }
  }
  return map
}

function parseFilenameMeta(file: string, fallbackIndex: number): { pageIndex: number; pageId: string; locale: string } {
  const base = path.basename(file)
  const match = base.match(/^(\d+)-(.+)-([a-z]{2}(?:-[A-Za-z]{2})?)\.png$/)
  if (match) {
    return { pageIndex: Number(match[1]), pageId: match[2], locale: match[3] }
  }
  return { pageIndex: fallbackIndex, pageId: path.basename(base, path.extname(base)), locale: 'unknown' }
}

function validateGridNumbers(opts: { columns: number; rows: number; perSheet: number; thumbWidth: number }): string | undefined {
  const { columns, rows, perSheet, thumbWidth } = opts
  if (!Number.isInteger(columns) || columns < 1 || columns > 8) return `columns 必须是 1..8 的整数，当前为 ${columns}`
  if (!Number.isInteger(rows) || rows < 1 || rows > 8) return `rows 必须是 1..8 的整数，当前为 ${rows}`
  if (!Number.isInteger(perSheet) || perSheet < 1 || perSheet > columns * rows) return `perSheet 必须是 1..${columns * rows} 的整数（不超过 columns×rows），当前为 ${perSheet}`
  if (!Number.isInteger(thumbWidth) || thumbWidth < 160 || thumbWidth > 1920) return `thumbWidth 必须是 160..1920 的整数，当前为 ${thumbWidth}`
}

export function validateSheetsOptions(opts: {
  columns: number
  rows: number
  perSheet: number
  thumbWidth: number
  format: string
  quality: number
}): string | undefined {
  const gridError = validateGridNumbers(opts)
  if (gridError) return gridError
  if (opts.format !== 'jpeg' && opts.format !== 'png') return `format 仅支持 jpeg 或 png：${opts.format}`
  if (!Number.isFinite(opts.quality) || opts.quality < 1 || opts.quality > 100) {
    return `quality 必须在 1..100 之间：${opts.quality}`
  }
  return undefined
}

export async function runSheetsCommand(options: SheetsOptions = {}): Promise<CommandResult> {
  const cwd = path.resolve(options.cwd ?? process.cwd())
  const outDir = path.resolve(cwd, options.outDir ?? '.slidecraft-qa')
  const config = options.config ?? {}
  let configInvalid = false
  try {
    validateQaConfig(config)
  } catch {
    configInvalid = true
  }
  const sheetConfig = config.sheets && typeof config.sheets === 'object' ? config.sheets : {}

  const columns = options.columns ?? sheetConfig.columns ?? 3
  const rows = options.rows ?? sheetConfig.rows ?? 2
  const perSheet = options.perSheet ?? sheetConfig.perSheet ?? columns * rows
  const thumbWidth = options.thumbWidth ?? sheetConfig.thumbWidth ?? 640
  const format = options.format ?? sheetConfig.format ?? 'jpeg'
  const quality = options.quality ?? sheetConfig.quality ?? 82
  const groupByLocale = options.groupByLocale ?? sheetConfig.groupByLocale ?? true

  const optionError = validateSheetsOptions({ columns, rows, perSheet, thumbWidth, format, quality })
  const visualOutDir = path.join(outDir, 'sheets-visual')
  let fromDir = options.fromDir
    ? path.resolve(cwd, options.fromDir)
    : path.join(outDir, 'screenshots', 'visual')

  let visualFailed = false
  let sourceVisual: { ok: boolean; runId: string; reportPath: string; pagesChecked: number } | undefined
  let existingPngs = optionError || configInvalid ? [] : await listPngFiles(fromDir)
  const shouldRunVisual = !configInvalid && !optionError && (Boolean(options.runVisual)
    || (!options.fromDir && !options.noVisualFallback && existingPngs.length === 0))

  if (shouldRunVisual) {
    const visualResult = await runVisualCommand({
      cwd,
      outDir: visualOutDir,
      config,
      root: options.root,
      configFile: options.configFile,
      viteConfigFile: options.viteConfigFile,
      baseUrl: options.baseUrl,
      query: options.query,
      headed: options.headed,
      edgePath: options.edgePath,
      slides: options.slides,
      locales: options.locales,
    })
    sourceVisual = {
      ok: visualResult.report.ok,
      runId: visualResult.report.runId,
      reportPath: visualResult.reportPath,
      pagesChecked: visualResult.report.summary.pagesChecked,
    }
    if (visualResult.exitCode !== 0) visualFailed = true
    if (!options.fromDir) fromDir = path.join(visualOutDir, 'screenshots', 'visual')
    existingPngs = await listPngFiles(fromDir)
  }

  return runSession(
    {
      command: 'sheets',
      cwd,
      outDir,
      config,
      args: {
        fromDir,
        columns,
        rows,
        perSheet,
        thumbWidth,
        format,
        quality,
        groupByLocale,
        runVisual: shouldRunVisual,
      },
    },
    async (session) => {
      if (optionError) {
        session.reporter.addIssue({ rule: 'sheets-config-invalid', severity: 'error', phase: 'sheets', message: optionError }, { bypassRules: true })
        return
      }
      if (!fsSync.existsSync(fromDir)) {
        session.reporter.addIssue({
          rule: 'sheets-source-dir-missing',
          phase: 'sheets',
          message: `找不到截图目录：${fromDir}。请先运行 visual、传 --run-visual 生成截图，或用 --from-dir 指定已有 PNG 目录。`,
          file: fromDir,
        }, { bypassRules: true })
        return
      }

      const reportMeta = await readVisualReportMeta(sourceVisual ? [visualOutDir, outDir] : [outDir])
      const localeFilter = options.locales
        ? new Set((Array.isArray(options.locales) ? options.locales : options.locales.split(',')).map((s) => s.trim()).filter(Boolean))
        : undefined
      const slideFilterRaw = options.slides ? String(options.slides) : undefined

      const allImages: DiscoveredImage[] = []
      for (let i = 0; i < existingPngs.length; i += 1) {
        const absFile = existingPngs[i]
        const base = path.basename(absFile)
        const meta = reportMeta.get(base) ?? parseFilenameMeta(absFile, i + 1)
        if (localeFilter && !localeFilter.has(meta.locale)) continue
        allImages.push({
          ...meta,
          screenshot: path.posix.join(path.basename(fromDir), base),
          file: base,
          sortIndex: i + 1,
        })
      }

      const targetSlideSet = slideFilterRaw ? new Set(resolveTargetSlides(10_000, slideFilterRaw)) : undefined
      const filteredImages = targetSlideSet
        ? allImages.filter((img) => targetSlideSet.has(img.pageIndex))
        : allImages

      if (!filteredImages.length) {
        session.reporter.addIssue({
          rule: 'sheets-no-screenshots',
          phase: 'sheets',
          message: `目录 ${fromDir} 中没有匹配的 PNG 截图（可用 --run-visual 先运行 visual 生成截图）。`,
          file: fromDir,
        }, { bypassRules: true })
        return
      }

      const groups = new Map<string, DiscoveredImage[]>()
      for (const img of filteredImages) {
        const key = groupByLocale ? img.locale : 'all'
        const arr = groups.get(key)
        if (arr) arr.push(img)
        else groups.set(key, [img])
      }
      for (const arr of groups.values()) {
        arr.sort((a, b) => a.pageIndex - b.pageIndex || a.sortIndex - b.sortIndex || a.pageId.localeCompare(b.pageId))
      }

      const sheetsOutDir = path.resolve(outDir, sheetConfig.outDir ?? 'sheets')
      await fs.mkdir(sheetsOutDir, { recursive: true })
      const oldFiles = await fs.readdir(sheetsOutDir).catch(() => [])
      for (const name of oldFiles) {
        if (/^sheet-.*\.(jpe?g|png)$/i.test(name)) {
          await fs.rm(path.join(sheetsOutDir, name), { force: true }).catch(() => undefined)
        }
      }

      const thumbHeight = Math.round(thumbWidth * 9 / 16)
      const gap = 24
      const headerHeight = 56
      const labelHeight = 38
      const sheetWidth = columns * thumbWidth + (columns + 1) * gap
      const sheetHeight = headerHeight + rows * (thumbHeight + labelHeight) + (rows + 1) * gap
      const extension = format === 'png' ? '.png' : '.jpg'

      const localeNames = [...groups.keys()].sort()
      const manifestItems: SheetManifestItem[] = []
      let globalSheetIndex = 0

      for (const locale of localeNames) {
        const images = groups.get(locale)!
        const totalPages = Math.max(1, Math.ceil(images.length / perSheet))
        for (let pageNo = 0; pageNo < totalPages; pageNo += 1) {
          globalSheetIndex += 1
          const chunk = images.slice(pageNo * perSheet, (pageNo + 1) * perSheet)
          const fileName = `sheet-${String(globalSheetIndex).padStart(2, '0')}${groupByLocale ? `-${safeFilePart(locale)}` : ''}${extension}`
          const absOut = path.join(sheetsOutDir, fileName)
          const firstIndex = chunk[0]?.pageIndex ?? 0
          const lastIndex = chunk[chunk.length - 1]?.pageIndex ?? 0

          const headerText = escapeXml(`SlideCraft QA sheets · locale: ${locale} · ${pageNo + 1}/${totalPages} · pages #${firstIndex}–#${lastIndex}`)
          const headerSvg = Buffer.from(
            `<svg width="${sheetWidth}" height="${headerHeight}" xmlns="http://www.w3.org/2000/svg">`
            + `<rect width="100%" height="100%" fill="#0f172a"/>`
            + `<text x="${gap}" y="36" fill="#f8fafc" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="24" font-weight="600">${headerText}</text>`
            + `</svg>`,
          )
          const composites: OverlayOptions[] = [{ input: headerSvg, left: 0, top: 0 }]

          for (let i = 0; i < chunk.length; i += 1) {
            const item = chunk[i]
            const col = i % columns
            const row = Math.floor(i / columns)
            const left = gap + col * (thumbWidth + gap)
            const top = headerHeight + gap + row * (thumbHeight + labelHeight + gap)
            const thumbBuffer = await sharp(path.join(fromDir, item.file))
              .resize(thumbWidth, thumbHeight, { fit: 'contain', background: '#e2e8f0' })
              .png()
              .toBuffer()
            composites.push({ input: thumbBuffer, left, top })

            const labelRaw = `#${item.pageIndex} ${item.pageId} (${item.locale})`
            const maxChars = Math.max(12, Math.floor(thumbWidth / 11))
            const labelText = escapeXml(labelRaw.length > maxChars ? `${labelRaw.slice(0, maxChars - 1)}…` : labelRaw)
            const labelSvg = Buffer.from(
              `<svg width="${thumbWidth}" height="${labelHeight}" xmlns="http://www.w3.org/2000/svg">`
              + `<rect width="100%" height="100%" fill="#1e293b"/>`
              + `<text x="12" y="26" fill="#f8fafc" font-family="Consolas, Segoe UI, monospace" font-size="19">${labelText}</text>`
              + `</svg>`,
            )
            composites.push({ input: labelSvg, left, top: top + thumbHeight })
          }

          let pipeline = sharp({
            create: { width: sheetWidth, height: sheetHeight, channels: 3, background: '#111827' },
          }).composite(composites)
          if (format === 'png') pipeline = pipeline.png()
          else pipeline = pipeline.jpeg({ quality, mozjpeg: true })
          await pipeline.toFile(absOut)

          const manifestPages: SheetPageRef[] = chunk.map((item) => ({
            pageIndex: item.pageIndex,
            pageId: item.pageId,
            locale: item.locale,
            screenshot: item.screenshot,
            file: item.file,
          }))
          manifestItems.push({
            index: globalSheetIndex,
            file: path.posix.join(path.basename(sheetsOutDir), fileName),
            absolutePath: absOut,
            locale,
            width: sheetWidth,
            height: sheetHeight,
            pages: manifestPages,
          })
        }
      }

      const manifest: SheetsManifest = {
        version: 1,
        generatedAt: new Date().toISOString(),
        sourceDir: fromDir,
        columns,
        rows,
        perSheet,
        thumbWidth,
        thumbHeight,
        format,
        groupByLocale,
        sheets: manifestItems,
      }
      const manifestPath = path.join(sheetsOutDir, 'sheets.json')
      await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8')

      session.reporter.locales = groupByLocale ? localeNames : ['all']
      session.reporter.setMeta({
        details: {
          ...(session.reporter.meta.details ?? {}),
          sheetsDir: sheetsOutDir,
          manifestFile: manifestPath,
          sheets: manifestItems.map((item) => ({ ...item, absolutePath: undefined })),
          sheetsCount: manifestItems.length,
          sourceImageCount: filteredImages.length,
          visualFailed,
          ...(sourceVisual ? { sourceVisual } : {}),
        },
      })

      if (visualFailed) {
        session.reporter.addIssue({
          severity: 'error',
          rule: 'sheets-source-visual-failed',
          phase: 'sheets',
          message: `为生成拼图而执行的 visual 存在硬失败（拼图已照常生成以便回看失败页），请同时查看 ${sourceVisual?.reportPath ?? path.join(visualOutDir, 'visual-report.json')} 修复视觉问题。`,
        })
      }

      session.reporter.addIssue({
        severity: 'info',
        rule: 'sheets-generated',
        phase: 'sheets',
        message: `已生成 ${manifestItems.length} 张缩略拼图（共 ${filteredImages.length} 页）与映射清单：${manifestPath}`,
        file: manifestPath,
      })
    },
  )
}

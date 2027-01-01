import fs from 'node:fs/promises'
import path from 'node:path'
import type { Page } from 'playwright-core'
import { applyCaptureCss, canvasLocator, ensureLocale, navigateToPage } from './deck-info.ts'
import type { QaReporter } from './reporter.ts'

export const MAX_CONSECUTIVE_NAV_FAILURES = 3

export type PagePreparationResult =
  | { ok: true; slideId: string }
  | { ok: false; rule: 'navigation-failed' | 'locale-switch-failed'; error: unknown }

export async function prepareTargetPage(page: Page, pageNumber: number, locale: string): Promise<PagePreparationResult> {
  let slideId: string
  try {
    slideId = await navigateToPage(page, pageNumber)
  } catch (error) {
    return { ok: false, rule: 'navigation-failed', error }
  }
  try {
    await ensureLocale(page, locale)
  } catch (error) {
    return { ok: false, rule: 'locale-switch-failed', error }
  }
  return { ok: true, slideId }
}

export type NavFailureAction = 'rethrow' | 'break-locale' | 'reload' | 'advance'

export function nextNavFailureAction(args: {
  consecutiveFailures: number
  hasNextPage: boolean
  signalAborted: boolean
  maxConsecutiveFailures?: number
}): NavFailureAction {
  if (args.signalAborted) return 'rethrow'
  const limit = args.maxConsecutiveFailures ?? MAX_CONSECUTIVE_NAV_FAILURES
  if (args.consecutiveFailures >= limit) return 'break-locale'
  return args.hasNextPage ? 'reload' : 'advance'
}

export async function captureNavigationFailureScreenshot(
  page: Page,
  outDir: string,
  screenshotRel: string,
): Promise<string | undefined> {
  try {
    const abs = path.join(outDir, screenshotRel)
    await fs.mkdir(path.dirname(abs), { recursive: true })
    await canvasLocator(page).screenshot({ path: abs, type: 'png', timeout: 5000 })
    return screenshotRel
  } catch {
    return undefined
  }
}

export function reportNavigationFailure(args: {
  reporter: QaReporter
  rule: 'navigation-failed' | 'locale-switch-failed'
  phase: string
  pageIndex: number
  pageId?: string
  locale: string
  error: unknown
  screenshot?: string
  pageErrors?: string[]
  pageErrorStacks?: string[]
}): void {
  const reason = args.error instanceof Error ? args.error.message : String(args.error)
  const label = args.rule === 'locale-switch-failed' ? '语言切换失败' : '页面导航失败'
  const pageErrors = args.pageErrors ?? []
  const stacks = args.pageErrorStacks ?? []
  const hasPageErrors = pageErrors.length > 0
  args.reporter.addIssue({
    severity: 'error',
    rule: args.rule,
    phase: args.phase,
    message: `${label}：目标页码 pageIndex=${args.pageIndex}，locale=${args.locale}，原始错误：${reason}${hasPageErrors ? `；同时捕获 ${pageErrors.length} 条页面运行时异常（详见 page-error 与 details.pageErrors）` : ''}`,
    pageIndex: args.pageIndex,
    ...(args.pageId !== undefined ? { pageId: args.pageId } : {}),
    locale: args.locale,
    screenshot: args.screenshot,
    suggestion: args.rule === 'navigation-failed' || hasPageErrors
      ? '优先排查页面运行时异常/组件递归，而非路由配置。'
      : undefined,
    details: {
      expectedPageIndex: args.pageIndex,
      pageIndex: args.pageIndex,
      ...(args.pageId !== undefined ? { pageId: args.pageId } : {}),
      locale: args.locale,
      originalError: reason,
      pageErrors,
      ...(stacks.length ? { pageErrorStacks: stacks } : {}),
    },
  }, { bypassRules: true })

  const seen = new Set<string>()
  pageErrors.forEach((msg, index) => {
    if (seen.has(msg)) return
    seen.add(msg)
    const stack = stacks[index]
    args.reporter.addIssue({
      severity: 'error',
      rule: 'page-error',
      phase: args.phase,
      message: `页面未捕获异常：${msg}`,
      pageIndex: args.pageIndex,
      ...(args.pageId !== undefined ? { pageId: args.pageId } : {}),
      locale: args.locale,
      screenshot: args.screenshot,
      details: {
        pageIndex: args.pageIndex,
        ...(args.pageId !== undefined ? { pageId: args.pageId } : {}),
        fromNavigationFailure: true,
        ...(stack ? { stack } : {}),
      },
    })
  })
}

export async function recoverTargetPage(
  page: Page,
  url: string,
  locale: string,
  options: { applyCss?: boolean } = {},
): Promise<boolean> {
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 })
    await page.waitForSelector('[data-slidecraft-canvas]', { timeout: 20_000 })
    await ensureLocale(page, locale)
    if (options.applyCss !== false) await applyCaptureCss(page)
    return true
  } catch {
    return false
  }
}

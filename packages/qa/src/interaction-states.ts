import path from 'node:path'
import type { Page } from 'playwright-core'
import type { QaReporter } from './reporter.ts'
import type { QaConfig } from './types.ts'
import { measureDomOverflowInBrowser } from './metrics.ts'
import { collectTypographyFindingsInBrowser, resolveTypographyOptions } from './typography.ts'
import { settlePage } from './settle.ts'
import { safeFilePart } from './page-visitor.ts'

export const INTERACTION_SCREENSHOT_DIR = 'screenshots/interaction'
export const MAX_STEP_REVEAL_STEPS = 50

export function resolveInteractionStatesEnabled(
  optionValue: boolean | undefined,
  configValue: boolean | undefined,
): boolean {
  return optionValue ?? configValue ?? false
}

export async function runInteractionStatesForPage(args: {
  page: Page
  reporter: QaReporter
  getScreenshot: (rel: string) => Promise<string>
  outDir: string
  settleTimeoutMs: number
  config: QaConfig
  typographyChecked: boolean
  slideId: string
  pageIndex: number
  locale: string
}): Promise<{ statesChecked: number; issueCount: number }> {
  const {
    page,
    reporter,
    getScreenshot,
    slideId,
    pageIndex,
    locale,
    settleTimeoutMs,
    config,
    typographyChecked,
  } = args
  const pageTag = `${String(pageIndex).padStart(2, '0')}-${safeFilePart(slideId)}-${safeFilePart(locale)}`
  const typographyOptions = resolveTypographyOptions(config.typography)
  const excludeSelectors = config.domOverflow?.excludeSelectors ?? []
  let statesChecked = 0
  let issueCount = 0

  const measureAndReport = async (stateLabel: string, screenshotRel: string, extraDetails: Record<string, unknown> = {}) => {
    const issuesBefore = reporter.issues.length
    const overflowCount = await page.evaluate(() => document.querySelectorAll('[data-slidecraft-canvas] [data-overflow]').length)
    if (overflowCount > 0) {
      reporter.addIssue({
        rule: 'slide-overflow',
        phase: 'visual',
        message: `页面内容超出画布（${overflowCount} 个容器触发 data-overflow）［交互态 ${stateLabel}］`,
        pageId: slideId,
        slideId,
        pageIndex,
        locale,
        screenshot: screenshotRel,
        selector: '[data-slidecraft-canvas] [data-overflow]',
        details: { count: overflowCount, state: stateLabel, ...extraDetails },
      })
    }
    const domOverflow = config.domOverflow?.enabled !== false
      ? await page.evaluate(measureDomOverflowInBrowser, { excludeSelectors })
      : []
    for (const item of domOverflow) {
      reporter.addIssue({
        severity: config.domOverflow?.severity ?? 'warning',
        rule: 'dom-overflow',
        phase: 'visual',
        message: `DOM 元素超出画布边界：${item.selector} "${item.text}"［交互态 ${stateLabel}］`,
        pageId: slideId,
        slideId,
        pageIndex,
        locale,
        screenshot: screenshotRel,
        selector: item.selector,
        details: { logicalRect: item.logicalRect, overflowPx: item.overflowPx, state: stateLabel, ...extraDetails },
      })
    }
    if (typographyChecked) {
      const typographyFindings = await page.evaluate(collectTypographyFindingsInBrowser, typographyOptions)
      for (const item of typographyFindings) {
        reporter.addIssue({
          severity: typographyOptions.severity,
          rule: item.rule,
          phase: 'visual',
          message: item.rule === 'typography-font-weight'
            ? `字重 ${item.fontWeight} 不在允许列表［交互态 ${stateLabel}］：${item.selector}`
            : `字号 ${item.fontSize}px 小于最小允许值 ${item.expectedMinFontSize}px［交互态 ${stateLabel}］：${item.selector}`,
          pageId: slideId,
          slideId,
          pageIndex,
          locale,
          screenshot: screenshotRel,
          selector: item.selector,
          details: {
            fontWeight: item.fontWeight,
            fontSize: item.fontSize,
            allowedFontWeights: item.expectedFontWeights,
            minFontSize: item.expectedMinFontSize,
            text: item.text,
            state: stateLabel,
            ...extraDetails,
          },
        })
      }
    }
    issueCount += reporter.issues.length - issuesBefore
    statesChecked += 1
  }

  const tablists = page.locator('[data-slidecraft-canvas] .tab-panel [role="tablist"]')
  const tablistCount = await tablists.count()
  for (let t = 0; t < tablistCount; t += 1) {
    const tablist = tablists.nth(t)
    if (!(await tablist.isVisible().catch(() => false))) continue
    const tabs = tablist.locator('button[role="tab"]')
    const tabCount = await tabs.count()
    for (let k = 0; k < tabCount; k += 1) {
      const tab = tabs.nth(k)
      try {
        if (!(await tab.isVisible().catch(() => false))) continue
        if ((await tab.getAttribute('aria-selected')) === 'true') continue
        const label = ((await tab.innerText()).trim() || (await tab.getAttribute('id')) || String(k)).replace(/\s+/g, ' ').slice(0, 60)
        await tab.click({ timeout: 5000 })
        await settlePage(page, { timeoutMs: settleTimeoutMs })
        const rel = path.posix.join(INTERACTION_SCREENSHOT_DIR, `${pageTag}-tab-${t}-${k}.png`)
        await getScreenshot(rel)
        await measureAndReport(`tab:${label}`, rel, { tabIndex: k, tabGroupIndex: t })
      } catch (error) {
        reporter.addIssue({
          severity: 'error',
          rule: 'page-evaluation-failed',
          phase: 'visual',
          message: `TabPanel 交互态巡检异常（tablist=${t}, tab=${k}）：${error instanceof Error ? error.message : String(error)}`,
          pageId: slideId,
          slideId,
          pageIndex,
          locale,
          details: { state: `tab:${k}`, tabGroupIndex: t, tabIndex: k, pass: 'interaction' },
        })
      }
    }
  }

  const stepReveals = page.locator('[data-slidecraft-canvas] .step-reveal')
  const stepRevealCount = await stepReveals.count()
  for (let r = 0; r < stepRevealCount; r += 1) {
    const root = stepReveals.nth(r)
    try {
      if (!(await root.isVisible().catch(() => false))) continue
      const totalSteps = await root.locator('.step-reveal__steps .step-reveal__step').count()
      if (totalSteps === 0) continue
      const nextButton = root.locator('.step-reveal__button--primary').first()
      for (let s = 0; s < MAX_STEP_REVEAL_STEPS; s += 1) {
        const info = await root.evaluate((el) => {
          const items = Array.from(el.querySelectorAll('.step-reveal__step'))
          const visible = items.filter((item) => item.classList.contains('step-reveal__step--visible')).length
          return { total: items.length, visible }
        })
        if (info.total === 0 || info.visible >= info.total) break
        if (!(await nextButton.isVisible().catch(() => false))) break
        if (await nextButton.isDisabled().catch(() => true)) break
        await nextButton.click({ timeout: 5000 })
      }
      await settlePage(page, { timeoutMs: settleTimeoutMs })
      const rel = path.posix.join(INTERACTION_SCREENSHOT_DIR, `${pageTag}-step-reveal-${r}-complete.png`)
      await getScreenshot(rel)
      await measureAndReport('step-reveal:complete', rel, { stepRevealIndex: r })
    } catch (error) {
      reporter.addIssue({
        severity: 'error',
        rule: 'page-evaluation-failed',
        phase: 'visual',
        message: `StepReveal 交互态巡检异常（index=${r}）：${error instanceof Error ? error.message : String(error)}`,
        pageId: slideId,
        slideId,
        pageIndex,
        locale,
        details: { state: 'step-reveal:complete', stepRevealIndex: r, pass: 'interaction' },
      })
    }
  }

  return { statesChecked, issueCount }
}

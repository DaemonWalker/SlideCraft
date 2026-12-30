import path from 'node:path'
import type { Page } from 'playwright-core'
import { prepareHttpTarget, runSession } from '../lifecycle.ts'
import { validateQaConfig } from '../config.ts'
import {
  buildPageUrl,
  canvasLocator,
  languageListbox,
  languageTrigger,
  navigateToPage,
  readCurrentSlideId,
  readDeckRuntimeInfo,
  resolveTargetSlides,
  seedLocaleStorage,
} from '../deck-info.ts'
import { settlePage } from '../settle.ts'
import type { CommandResult, QaConfig } from '../types.ts'

export async function isOverviewDialogOpen(page: Page): Promise<boolean> {
  const dialog = page.locator('dialog[open].deck-dialog--overview').first()
  return (await dialog.count()) > 0 && (await dialog.isVisible().catch(() => false))
}

export async function isNotesDialogOpen(page: Page): Promise<boolean> {
  const dialog = page.locator('dialog[open].deck-dialog--notes').first()
  return (await dialog.count()) > 0 && (await dialog.isVisible().catch(() => false))
}

export async function isHelpDialogOpen(page: Page): Promise<boolean> {
  const dialog = page.locator('dialog[open].deck-dialog--help').first()
  return (await dialog.count()) > 0 && (await dialog.isVisible().catch(() => false))
}

export async function isLanguageMenuOpen(page: Page): Promise<boolean> {
  const trigger = languageTrigger(page)
  if (!(await trigger.isVisible().catch(() => false))) return false
  const expanded = await trigger.getAttribute('aria-expanded')
  if (expanded !== 'true') return false
  const listbox = page.locator('ul[role="listbox"]').first()
  return (await listbox.count()) > 0 && (await listbox.isVisible().catch(() => false))
}

export interface SmokeOptions {
  cwd?: string
  outDir?: string
  config?: QaConfig
  root?: string
  configFile?: string
  viteConfigFile?: string
  baseUrl?: string
  query?: string
  headed?: boolean
  edgePath?: string
  settleTimeoutMs?: number
}

export async function runSmokeCommand(options: SmokeOptions = {}): Promise<CommandResult> {
  const cwd = path.resolve(options.cwd ?? process.cwd())
  const outDir = path.resolve(cwd, options.outDir ?? '.slidecraft-qa')
  const config = options.config ?? {}
  const settleTimeoutMs = options.settleTimeoutMs ?? config.settleTimeoutMs ?? 2500

  return runSession(
    {
      command: 'smoke',
      cwd,
      outDir,
      config,
      args: { baseUrl: options.baseUrl, root: options.root },
    },
    async (session) => {
      try {
        validateQaConfig(config)
      } catch (error) {
        session.reporter.addIssue({
          severity: 'error',
          rule: 'qa-config-invalid',
          phase: 'smoke',
          message: error instanceof Error ? error.message : String(error),
        }, { bypassRules: true })
        return
      }
      const { baseUrl } = await prepareHttpTarget(session, options)
      const browser = session.browser!
      const context = session.trackContext(await browser.newContext({
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1,
      }))
      try {
      await seedLocaleStorage(context, config.locales?.[0] ?? 'zh-CN')
      const page = await context.newPage()
      const pageErrors: string[] = []
      page.on('pageerror', (e) => pageErrors.push(e.message))
      await page.goto(buildPageUrl(baseUrl, 1, options.query), { waitUntil: 'domcontentloaded', timeout: 30_000 })
      const runtimeInfo = await readDeckRuntimeInfo(page)
      const slideCount = runtimeInfo.slideCount
      const locales = config.locales ?? runtimeInfo.locales
      session.reporter.locales = locales

      const checks: Array<{ name: string; ok: boolean; details?: Record<string, unknown> }> = []
      let currentSubStep = ''
      const runStep = async (name: string, fn: (sub: (label: string) => void) => Promise<Record<string, unknown> | void>) => {
        currentSubStep = ''
        const sub = (label: string) => { currentSubStep = label }
        try {
          if (session.signal.aborted) return
          const details = (await fn(sub)) ?? undefined
          checks.push({ name, ok: true, details })
        } catch (error) {
          checks.push({ name, ok: false, details: { error: error instanceof Error ? error.message : String(error), interrupted: session.signal.aborted } })
          if (session.signal.aborted) return
          session.reporter.addIssue({
            rule: 'smoke-check-failed',
            phase: 'smoke',
            message: `冒烟检查失败 [${name}]${currentSubStep ? ` (子步骤 ${currentSubStep})` : ''}：${error instanceof Error ? error.message : String(error)}`,
            locale: await page.evaluate(() => document.documentElement.lang).catch(() => '-'),
            details: { check: name },
          })
        }
      }

      const assertState = (cond: boolean, msg: string) => {
        if (!cond) throw new Error(msg)
      }
      const assertHash = async (expectedN: number) => {
        await page.waitForFunction((n) => {
          const m = window.location.hash.match(/^#\/(\d+)$/)
          return Boolean(m && Number(m[1]) === n)
        }, expectedN, { timeout: 5000 })
      }

      const allNumbers = Array.from({ length: slideCount }, (_, i) => i + 1)
      const slideIds: string[] = []
      for (const n of allNumbers) {
        if (session.signal.aborted) break
        slideIds.push(await navigateToPage(page, n))
      }
      const smokeInitialLocale = await page.evaluate(() => document.documentElement.lang).catch(() => locales[0] ?? '-')

      await runStep('slide-order-count-and-ids', async () => {
        assertState(slideIds.length === slideCount, `收集页数 ${slideIds.length} 与页数声明 ${slideCount} 不一致`)
        assertState(slideIds.every(Boolean), '存在空 data-slide-id')
        assertState(new Set(slideIds).size === slideIds.length, `页 ID 存在重复：${slideIds.join(',')}`)
        return { slideCount, slideIds }
      })

      await runStep('keyboard-navigation-and-hash-sync', async () => {
        await navigateToPage(page, 1, slideIds[0])
        await page.keyboard.press('ArrowRight')
        await assertHash(Math.min(2, slideCount))
        assertState((await readCurrentSlideId(page)) === slideIds[Math.min(2, slideCount) - 1], 'ArrowRight 后页面 ID 未前进')
        await page.keyboard.press('ArrowLeft')
        await assertHash(1)
        await page.keyboard.press('End')
        await assertHash(slideCount)
        assertState((await readCurrentSlideId(page)) === slideIds[slideCount - 1], 'End 后未到末页')
        await page.keyboard.press('ArrowRight')
        assertState(windowHashMatchesHash((await page.evaluate(() => window.location.hash)), slideCount), '末页 ArrowRight 未停在末页')
        await page.keyboard.press('Home')
        await assertHash(1)
        await page.keyboard.press('ArrowLeft')
        assertState(windowHashMatchesHash((await page.evaluate(() => window.location.hash)), 1), '首页 ArrowLeft 未停在首页')

        await page.evaluate(() => { window.location.hash = '/2' })
        if (slideCount >= 2) {
          await page.waitForFunction((expectedId) => {
            const el = document.querySelector('[data-slidecraft-canvas] [data-slide-id]')
            return el?.getAttribute('data-slide-id') === expectedId
          }, slideIds[1], { timeout: 5000 })
        }
        await navigateToPage(page, 1, slideIds[0])
      })

      await runStep('overview-notes-help-open-and-escape-close', async (sub) => {
        sub('initial-closed-check')
        assertState(!(await isOverviewDialogOpen(page)), '初始状态误判总览已打开（存在非 dialog 的 overview class 元素时不得误判）')
        assertState((await page.locator('dialog[open]').count()) === 0, '初始存在已打开的 dialog')

        const expectOpen = async (label: string, selector: string, checkFn: () => Promise<boolean>) => {
          sub(`open-${label}`)
          await page.waitForSelector(selector, { state: 'visible', timeout: 5000 })
          assertState(await checkFn(), `${label} 已渲染但 isVisible/dialog 检查为 false`)
        }
        const expectAllClosed = async (label: string) => {
          sub(`close-${label}`)
          await page.keyboard.press('Escape')
          await page.waitForFunction(() => {
            if (document.querySelectorAll('dialog[open]').length !== 0) return false
            const d = document.querySelector('dialog.deck-dialog')
            if (!d) return true
            return !d.classList.contains('deck-dialog--overview')
              && !d.classList.contains('deck-dialog--notes')
              && !d.classList.contains('deck-dialog--help')
          }, undefined, { timeout: 5000 })
        }

        await page.keyboard.press('o')
        await expectOpen('overview-o', 'dialog.deck-dialog--overview[open]', () => isOverviewDialogOpen(page))
        const itemCount = await page.locator('dialog[open] .overview-item').count()
        assertState(itemCount === slideCount, `总览条目数 ${itemCount} 与页数 ${slideCount} 不一致`)
        await expectAllClosed('overview-o')
        assertState(!(await isOverviewDialogOpen(page)), 'Escape 后总览仍打开')

        await page.locator('[data-action="overview"]').first().click()
        await expectOpen('overview-click', 'dialog.deck-dialog--overview[open]', () => isOverviewDialogOpen(page))
        await expectAllClosed('overview-click')

        await page.keyboard.press('n')
        await expectOpen('notes-n', 'dialog.deck-dialog--notes[open]', () => isNotesDialogOpen(page))
        await expectAllClosed('notes-n')

        await page.locator('[data-action="notes"]').first().click()
        await expectOpen('notes-click', 'dialog.deck-dialog--notes[open]', () => isNotesDialogOpen(page))
        await expectAllClosed('notes-click')

        await page.keyboard.press('?')
        await expectOpen('help-question', 'dialog.deck-dialog--help[open]', () => isHelpDialogOpen(page))
        await expectAllClosed('help-question')

        await page.locator('[data-action="help"]').first().click()
        await expectOpen('help-click', 'dialog.deck-dialog--help[open]', () => isHelpDialogOpen(page))
        await expectAllClosed('help-click')
        sub('done')
      })

      await runStep('fullscreen-native-and-framework-state', async () => {
        const before = await page.evaluate(() => ({ native: Boolean(document.fullscreenElement), framework: Boolean(document.querySelector('.app-shell--fullscreen')) }))
        await page.locator('[data-action="fullscreen"]').first().click()
        await page.waitForTimeout(1200)
        const during = await page.evaluate(() => ({ native: Boolean(document.fullscreenElement), framework: Boolean(document.querySelector('.app-shell--fullscreen')) }))
        let exited = { native: false, framework: false }
        if (during.native || during.framework) {
          assertState(during.framework, '原生或框架全屏激活但框架 .app-shell--fullscreen 状态未同步')
          await page.keyboard.press('f')
          try {
            await page.waitForFunction(() => !document.fullscreenElement && !document.querySelector('.app-shell--fullscreen'), undefined, { timeout: 3000 })
          } catch {
            await page.keyboard.press('Escape')
            await page.waitForFunction(() => !document.fullscreenElement, undefined, { timeout: 3000 }).catch(() => undefined)
          }
          exited = await page.evaluate(() => ({ native: Boolean(document.fullscreenElement), framework: Boolean(document.querySelector('.app-shell--fullscreen')) }))
          assertState(!exited.framework, '退出后框架全屏 class 仍存在')
        }
        return { before, during, exited, nativeCovered: during.native }
      })

      await runStep('small-viewport-1280x800-16-9', async () => {
        await page.setViewportSize({ width: 1280, height: 800 })
        await settlePage(page, { timeoutMs: settleTimeoutMs })
        const box = await canvasLocator(page).boundingBox()
        assertState(Boolean(box), '1280x800 下画布 boundingBox 为空')
        const ratio = box!.width / box!.height
        const overflowCount = await page.evaluate(() => document.querySelectorAll('[data-slidecraft-canvas] [data-overflow]').length)
        assertState(Math.abs(ratio - 16 / 9) < 0.02, `小视口画布宽高比 ${ratio.toFixed(4)} 偏离 16:9`)
        assertState(box!.width <= 1281 && box!.height <= 801, `小视口画布超出视口：${box!.width}x${box!.height}`)
        assertState(overflowCount === 0, `小视口存在 data-overflow（${overflowCount}）`)
        await page.setViewportSize({ width: 1440, height: 900 })
        return { width: box!.width, height: box!.height, ratio }
      })

      await runStep('language-picker-keyboard-and-locale', async () => {
        const trigger = languageTrigger(page)
        assertState((await trigger.count()) > 0, '未找到语言选择器触发器')
        await trigger.focus()
        const initialExpanded = await trigger.getAttribute('aria-expanded')
        assertState(initialExpanded === 'false', `菜单初始 aria-expanded 异常：${initialExpanded}`)
        assertState(!(await isLanguageMenuOpen(page)), '菜单关闭时误判为已打开（DOM 残留 option 不影响判定）')

        await page.keyboard.press('Enter')
        await page.waitForFunction(() => document.querySelector('.language-picker__trigger')?.getAttribute('aria-expanded') === 'true', undefined, { timeout: 5000 })
        assertState(await isLanguageMenuOpen(page), 'Enter 打开后菜单不可见或 aria-expanded 未更新')
        const activeBefore = await trigger.getAttribute('aria-activedescendant')
        await page.keyboard.press('ArrowDown')
        const activeAfter = await trigger.getAttribute('aria-activedescendant')
        assertState(activeAfter !== activeBefore, '方向键 ArrowDown 未更新 aria-activedescendant')
        await page.keyboard.press('Escape')
        await page.waitForFunction(() => document.querySelector('.language-picker__trigger')?.getAttribute('aria-expanded') === 'false', undefined, { timeout: 5000 })
        assertState(!(await isLanguageMenuOpen(page)), 'Escape 后菜单仍打开')

        const startLang = await page.evaluate(() => document.documentElement.lang)
        const targetLocale = startLang === 'zh-CN' ? 'en' : 'zh-CN'
        await trigger.click()
        await page.waitForFunction(() => document.querySelector('.language-picker__trigger')?.getAttribute('aria-expanded') === 'true', undefined, { timeout: 5000 })
        await page.locator(`ul[role="listbox"] [data-locale="${targetLocale}"]`).first().click()
        await page.waitForFunction((loc) => document.documentElement.lang === loc, targetLocale, { timeout: 5000 })
        assertState((await trigger.getAttribute('aria-expanded')) === 'false', '选择语言后菜单未关闭')

        await trigger.click()
        await page.waitForFunction(() => document.querySelector('.language-picker__trigger')?.getAttribute('aria-expanded') === 'true', undefined, { timeout: 5000 })
        await page.locator(`ul[role="listbox"] [data-locale="${startLang}"]`).first().click()
        await page.waitForFunction((loc) => document.documentElement.lang === loc, startLang, { timeout: 5000 })
      })

      await runStep('image-preview-open-close-and-focus', async () => {
        const triggerSelector = '[data-slidecraft-canvas] button[aria-haspopup="dialog"]'
        let foundOnPage = 0
        for (const n of resolveTargetSlides(slideCount)) {
          if (session.signal.aborted) break
          await navigateToPage(page, n)
          const buttons = page.locator(triggerSelector)
          const count = await buttons.count()
          for (let i = 0; i < count; i += 1) {
            if (await buttons.nth(i).isVisible().catch(() => false)) {
              foundOnPage = n
              break
            }
          }
          if (foundOnPage) break
        }
        if (!foundOnPage) {
          session.reporter.addIssue({
            severity: 'info',
            rule: 'image-preview-skipped',
            phase: 'smoke',
            message: '课件页面没有可放大图片（可见 button[aria-haspopup="dialog"]），图片预览冒烟明确记为 skipped。',
          })
          return { skipped: true, reason: '课件没有可放大图片（可见 button[aria-haspopup="dialog"]）' }
        }

        const button = page.locator(triggerSelector).first()
        const buttonHandle = await button.elementHandle()
        assertState(Boolean(buttonHandle), '找不到图片预览触发按钮 elementHandle')
        const waitClosedAndFocusBack = async (label: string) => {
          await page.waitForFunction(() => {
            const open = Array.from(document.querySelectorAll('dialog[open]')).filter((d) => (d as HTMLElement).offsetParent !== null || getComputedStyle(d).display !== 'none')
            return open.length === 0
          }, undefined, { timeout: 5000 })
          await page.waitForFunction((el) => document.activeElement === el, buttonHandle, { timeout: 5000 }).catch(async () => {
            const active = await page.evaluate(() => (document.activeElement as HTMLElement | null)?.outerHTML?.slice(0, 160) ?? 'null')
            throw new Error(`${label} 后焦点未归还触发按钮（当前 activeElement：${active}）`)
          })
        }

        await button.click()
        const openDialog = page.locator('dialog[open]').filter({ has: page.locator('img') }).first()
        await openDialog.waitFor({ state: 'visible', timeout: 5000 })
        assertState(await openDialog.isVisible(), '图片预览 dialog[open] 打开但 isVisible 为 false')
        assertState(await page.getByRole('dialog').count() >= 1, 'role="dialog" 语义下未找到可见预览弹层')
        assertState(await openDialog.locator('img').first().isVisible(), '预览弹层内图片不可见')
        await page.waitForFunction(() => {
          const dialogs = Array.from(document.querySelectorAll('dialog[open]'))
          return dialogs.some((d) => d === document.activeElement || d.contains(document.activeElement))
        }, undefined, { timeout: 5000 })

        await page.keyboard.press('Escape')
        await waitClosedAndFocusBack('Escape 关闭图片预览')

        await button.click()
        await openDialog.waitFor({ state: 'visible', timeout: 5000 })
        const closeButton = openDialog.locator('button').first()
        assertState(await closeButton.isVisible(), '预览弹层内未找到可见关闭按钮')
        await closeButton.click()
        await waitClosedAndFocusBack('点击关闭按钮关闭图片预览')

        return { skipped: false, slideNumber: foundOnPage, testedEscape: true, testedCloseButton: true, focusRestored: true }
      })

      await runStep('touch-swipe-navigation', async () => {
        const touchContext = session.trackContext(await browser.newContext({
          viewport: { width: 1440, height: 900 },
          deviceScaleFactor: 1,
          hasTouch: true,
        }))
        try {
        await seedLocaleStorage(touchContext, locales[0] ?? 'zh-CN')
        const touchPage = await touchContext.newPage()
        await touchPage.goto(buildPageUrl(baseUrl, 1, options.query), { waitUntil: 'domcontentloaded', timeout: 30_000 })
        await touchPage.waitForSelector('[data-slidecraft-canvas] [data-slide-id]', { timeout: 20_000 })
        await touchPage.evaluate((locale) => {
          try { window.localStorage.setItem('slidecraft-locale', locale) } catch { /* storage optional */ }
        }, locales[0] ?? 'zh-CN')
        await navigateToPage(touchPage, 1, slideIds[0])

        await touchPage.evaluate(() => {
          const bag: Array<Record<string, unknown>> = []
          ;(window as unknown as { __qaTouchTrace?: unknown }).__qaTouchTrace = bag
          for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
            window.addEventListener(type, (event) => {
              const te = event as TouchEvent
              const arr = (window as unknown as { __qaTouchTrace?: Array<Record<string, unknown>> }).__qaTouchTrace
              if (!arr) return
              arr.push({ type, touches: te.touches.length, cx: Math.round(te.changedTouches[0]?.clientX ?? 0), cy: Math.round(te.changedTouches[0]?.clientY ?? 0) })
              if (arr.length > 20) arr.shift()
            }, true)
          }
        })

        const cdp = await touchContext.newCDPSession(touchPage)
        const box = await canvasLocator(touchPage).boundingBox()
        assertState(Boolean(box), '触屏测试无法获取画布 boundingBox')
        const cx = box!.x + box!.width / 2
        const cy = box!.y + box!.height / 2
        let currentTouchCase = 'init'

        const swipe = async (dx: number, dy: number) => {
          const pts = await touchPage.evaluate(({ cx, cy, dx, dy, boxTop, boxBottom }) => {
            const fromX = cx + dx / 2
            const toX = cx - dx / 2
            const centerY = cy - dy / 2
            for (const offset of [0, -50, 50, -100, 100]) {
              const baseY = centerY + offset
              const startY = baseY
              const endY = baseY + dy
              if (startY < boxTop + 8 || endY < boxTop + 8 || startY > boxBottom - 8 || endY > boxBottom - 8) continue
              const a = document.elementFromPoint(fromX, startY)
              const b = document.elementFromPoint(toX, endY)
              const bad = (el: Element | null) => !el || Boolean(el.closest('img, a, button, pre, code, input, select, textarea, [draggable="true"]'))
              if (!bad(a) && !bad(b)) return { startX: fromX, startY, endX: toX, endY }
            }
            return { startX: fromX, startY: cy - dy / 2, endX: toX, endY: cy + dy / 2 }
          }, { cx, cy, dx, dy, boxTop: box!.y, boxBottom: box!.y + box!.height })
          await touchPage.evaluate(() => { (window as unknown as { __qaTouchTrace?: unknown[] }).__qaTouchTrace = [] })
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts.startX, y: pts.startY, id: 1 }] })
          await touchPage.waitForTimeout(50)
          for (const ratio of [0.25, 0.5, 0.75, 1]) {
            const x = pts.startX + (pts.endX - pts.startX) * ratio
            const y = pts.startY + (pts.endY - pts.startY) * ratio
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: 1 }] })
            await touchPage.waitForTimeout(40)
          }
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
          await touchPage.waitForTimeout(260)
        }

        const readTouchDiag = async () => {
          const info = await touchPage.evaluate(() => ({
            hash: location.hash,
            trace: (window as unknown as { __qaTouchTrace?: unknown[] }).__qaTouchTrace ?? [],
          })).catch(() => ({ hash: '?', trace: [] }))
          return `case=${currentTouchCase} 当前 hash=${info.hash} touchTrace=${JSON.stringify(info.trace).slice(0, 500)}`
        }

        const expectPage = async (expectedN: number, label: string) => {
          await touchPage.waitForFunction((n) => window.location.hash === `#/${n}`, expectedN, { timeout: 5000 })
          const currentId = await readCurrentSlideId(touchPage)
          const expectedId = slideIds[expectedN - 1]
          assertState(currentId === expectedId, `${label}：期望页面 ID ${expectedId}，实际 ${currentId}（hash=${await touchPage.evaluate(() => location.hash)}）`)
        }

        const results: Record<string, unknown>[] = []
        try {
          if (slideCount >= 2) {
            currentTouchCase = 'swipe-left-next'
            await swipe(200, 0)
            await expectPage(2, '左滑 dx=-200 应翻到第 2 页')
            results.push({ case: 'swipe-left-next', ok: true, page: 2 })

            currentTouchCase = 'swipe-right-previous'
            await swipe(-200, 0)
            await expectPage(1, '右滑 dx=+200 应回到第 1 页')
            results.push({ case: 'swipe-right-previous', ok: true, page: 1 })
          }

          currentTouchCase = 'boundary-60px-no-turn'
          await swipe(60, 0)
          assertState((await touchPage.evaluate(() => location.hash)) === '#/1', '边界阈值 dx=-60（等于 60px）不应翻页')
          results.push({ case: 'boundary-60px-no-turn', ok: true })

          currentTouchCase = 'below-threshold-no-turn'
          await swipe(40, 0)
          assertState((await touchPage.evaluate(() => location.hash)) === '#/1', '小于阈值 dx=-40 不应翻页')
          results.push({ case: 'below-threshold-no-turn', ok: true })

          currentTouchCase = 'vertical-dominant-no-turn'
          await swipe(80, 200)
          assertState((await touchPage.evaluate(() => location.hash)) === '#/1', '垂直主导滑动（dx=-80, dy=-200，|dx| < |dy|*1.3）不应翻页')
          results.push({ case: 'vertical-dominant-no-turn', ok: true })
        } catch (error) {
          throw new Error(`${error instanceof Error ? error.message : String(error)}（${await readTouchDiag()}）`)
        }

        return { skipped: false, transport: 'CDP Input.dispatchTouchEvent', threshold: { absDxPx: 60, dxToDyRatio: 1.3 }, results }
        } finally {
          await touchContext.close().catch(() => undefined)
        }
      })

      await runStep('hash-boundary-clamp-and-page-errors', async () => {
        await page.evaluate(() => { window.location.hash = '/999999' })
        await page.waitForFunction((lastId) => {
          const el = document.querySelector('[data-slidecraft-canvas] [data-slide-id]')
          return el?.getAttribute('data-slide-id') === lastId
        }, slideIds[slideCount - 1], { timeout: 5000 })
        assertState(pageErrors.length === 0, `smoke 过程中出现 pageerror：${pageErrors.join('; ')}`)
      })

      const smokeIssues = session.reporter.issues.filter((i) => i.phase === 'smoke')
      const smokeErrors = smokeIssues.filter((i) => i.severity === 'error').length
      session.reporter.addPage({
        pageId: slideIds[0] ?? '-',
        slideId: slideIds[0] ?? '-',
        pageIndex: 1,
        locale: smokeInitialLocale,
        phase: 'smoke',
        ok: smokeErrors === 0 && checks.every((c) => c.ok),
        issueCount: smokeErrors,
        warningCount: smokeIssues.filter((i) => i.severity === 'warning').length,
      })
      session.reporter.setMeta({
        details: {
          ...(session.reporter.meta.details ?? {}),
          smokeChecks: checks,
        },
      })
      void languageListbox
      } finally {
        await context.close().catch(() => undefined)
      }
    },
  )
}

function windowHashMatchesHash(actual: string, expectedN: number) {
  return actual === `#/${expectedN}`
}

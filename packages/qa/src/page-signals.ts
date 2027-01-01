import type { Page } from 'playwright-core'

export interface PageSignalDrain {
  pageErrors: string[]
  pageErrorStacks: string[]
  consoleErrors: string[]
  overflowWarnings: string[]
  otherSlideCraftWarnings: string[]
}

export interface SignalCollectors {
  drain: () => PageSignalDrain
  allPageErrors: () => string[]
}

export function attachSignalCollectors(page: Page, options?: { warnings?: boolean }): SignalCollectors {
  const includeWarnings = options?.warnings !== false
  const pageErrors: string[] = []
  const pageErrorStacks: string[] = []
  const consoleErrors: string[] = []
  const overflowWarnings: string[] = []
  const otherSlideCraftWarnings: string[] = []
  let pageErrorCursor = 0
  let consoleErrorCursor = 0
  let overflowCursor = 0
  let otherWarningCursor = 0

  page.on('pageerror', (error) => {
    pageErrors.push(error.message)
    pageErrorStacks.push(error.stack || error.message)
  })
  page.on('console', (msg) => {
    const text = msg.text()
    if (includeWarnings && text.includes('[SlideCraft]')) {
      if (text.includes('超出') || text.includes('溢出')) overflowWarnings.push(text)
      else otherSlideCraftWarnings.push(text)
    } else if (msg.type() === 'error') {
      consoleErrors.push(text)
    }
  })

  return {
    drain(): PageSignalDrain {
      const batch: PageSignalDrain = {
        pageErrors: pageErrors.slice(pageErrorCursor),
        pageErrorStacks: pageErrorStacks.slice(pageErrorCursor),
        consoleErrors: consoleErrors.slice(consoleErrorCursor),
        overflowWarnings: overflowWarnings.slice(overflowCursor),
        otherSlideCraftWarnings: otherSlideCraftWarnings.slice(otherWarningCursor),
      }
      pageErrorCursor = pageErrors.length
      consoleErrorCursor = consoleErrors.length
      overflowCursor = overflowWarnings.length
      otherWarningCursor = otherSlideCraftWarnings.length
      return batch
    },
    allPageErrors(): string[] {
      return pageErrors.slice()
    },
  }
}

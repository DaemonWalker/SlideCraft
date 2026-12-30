import type { Plugin } from 'vite'

export interface ModuleGraphOptions {
  isShowcaseMode?: boolean
}

export function findForbiddenModules(moduleIds: Iterable<string>, options: ModuleGraphOptions = {}): string[] {
  const isShowcaseMode = options.isShowcaseMode ?? false
  const offenders: string[] = []

  for (const rawId of moduleIds) {
    const id = rawId.replace(/\\/g, '/').split('?')[0]
    const isQaOrPlaywright =
      id.includes('/packages/qa/') ||
      id.includes('@slidecraft/qa') ||
      /(^|\/)playwright(-core)?(\/|$)/.test(id) ||
      id.includes('slidecraft.qa.config') ||
      id.includes('/packages/qa/fixtures/') ||
      id.includes('installQaBridge')
    const isShowcaseModule =
      id.endsWith('/ShowcaseApp.vue') ||
      id.includes('/src/showcase/') ||
      id.includes('/ShowcaseApp.vue?')

    if (isQaOrPlaywright || (!isShowcaseMode && isShowcaseModule)) {
      offenders.push(rawId)
    }
  }

  return offenders
}

export const FORBIDDEN_HTML_MARKERS = [
  'installQaBridge',
  '__SLIDECRAFT_QA_BRIDGE__',
  '__SLIDECRAFT_QA__',
  'playwright-core',
  'slidecraft.qa.config',
  '@slidecraft/qa',
  'packages/qa/fixtures',
] as const

export function findForbiddenHtmlMarkers(html: string, extraMarkers: string[] = []): string[] {
  const markers = [...FORBIDDEN_HTML_MARKERS, ...extraMarkers]
  return markers.filter((marker) => html.includes(marker))
}

export const moduleGraphGuard = (options: ModuleGraphOptions & { htmlMarkers?: string[] } = {}): Plugin => {
  let isShowcaseMode = options.isShowcaseMode ?? false
  return {
    name: 'slidecraft:module-graph-guard',
    configResolved(config) {
      if (options.isShowcaseMode === undefined) isShowcaseMode = config.mode === 'showcase'
    },
    generateBundle(_bundleOptions, bundle) {
      const moduleIds = new Set<string>()
      for (const id of this.getModuleIds()) moduleIds.add(id)
      for (const item of Object.values(bundle)) {
        if (item.type === 'chunk') {
          for (const id of Object.keys(item.modules)) moduleIds.add(id)
        }
      }

      const forbidden = findForbiddenModules(moduleIds, { isShowcaseMode })
      if (forbidden.length > 0) {
        this.error(`[SlideCraft] 生产构建模块图包含禁止模块：\n${forbidden.join('\n')}`)
      }

      for (const [fileName, item] of Object.entries(bundle)) {
        if (fileName.endsWith('.html') && item.type === 'asset' && typeof item.source === 'string') {
          const markers = findForbiddenHtmlMarkers(item.source, options.htmlMarkers)
          if (markers.length > 0) {
            this.error(`[SlideCraft] 生产 HTML ${fileName} 包含禁止的 QA/Playwright 特征字符串：${markers.join(', ')}`)
          }
        }
      }
    },
  }
}

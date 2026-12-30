import type { Plugin } from 'vite'

/**
 * Pure module-graph policy check shared by vite.config.ts and automated tests.
 * Returns module ids that must never appear in the requested build mode.
 */
export function findForbiddenModules(
  moduleIds: Iterable<string>,
  options: { isShowcaseMode?: boolean } = {},
): string[] {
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

/**
 * Build-time guard: inspects both Rollup chunk.modules and this.getModuleIds()
 * so forbidden modules cannot hide behind dynamic imports or asset queries.
 */
export const moduleGraphGuard = (): Plugin => {
  let isShowcaseMode = false
  return {
    name: 'slidecraft:module-graph-guard',
    configResolved(config) {
      isShowcaseMode = config.mode === 'showcase'
    },
    generateBundle(_options, bundle) {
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
    },
  }
}

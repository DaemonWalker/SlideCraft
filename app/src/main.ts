import { createApp, defineComponent, h } from 'vue'
import { createSlideCraftApp, registerMessages } from '@slidecraft/core'
import { demoDeck } from '../../decks/demo'
import { blueprintDeck } from '../../decks/blueprint'
import { resolveDeckParam } from './deckParam'

if (import.meta.env.MODE === 'showcase') {
  void Promise.all([
    import('./showcase/ShowcaseApp.vue'),
    import('./showcase/messages'),
  ]).then(([{ default: ShowcaseApp }, { showcaseMessages }]) => {
    registerMessages('showcase', showcaseMessages)
    createSlideCraftApp({ rootComponent: ShowcaseApp })
  }).catch((error: unknown) => {
    console.error('[SlideCraft] 加载展示站失败。', error)
  })
} else {
  const resolution = resolveDeckParam(window.location.search)
  if (resolution.kind === 'unknown') {
    const message = `[SlideCraft] 未知课件参数 "${resolution.value}"（仅支持 blueprint，省略 deck 或留空使用默认 demo）`
    console.error(message)
    createApp(defineComponent({
      name: 'UnknownDeckParamPage',
      setup() {
        return () => h('main', {
          role: 'alert',
          'data-unknown-deck': resolution.value,
          style: 'box-sizing:border-box;padding:64px;font-family:sans-serif;color:#0f172a;background:#f8fafc;min-height:100vh;',
        }, [
          h('h1', { style: 'font-size:28px;margin:0 0 16px;' }, '未知课件参数'),
          h('p', { 'data-testid': 'unknown-deck-value' }, `未知课件参数 ${resolution.value}`),
          h('p', null, message),
        ])
      },
    })).mount('#app')
  } else {
    createSlideCraftApp({
      deck: resolution.kind === 'blueprint' ? blueprintDeck : demoDeck,
    })
  }
}

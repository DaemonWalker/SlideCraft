import { defineDeck } from '@slidecraft/core'
import syncMain from './slides/sync-main'
import syncNext from './slides/sync-next'
import syncThird from './slides/sync-third'
import messages from './messages'

export default defineDeck({
  id: 'qa-fixture-presenter-sync',
  defaultLocale: 'zh-CN',
  locales: ['zh-CN', 'en'],
  messages,
  slides: [syncMain, syncNext, syncThird],
})

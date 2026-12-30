import { defineDeck } from '@slidecraft/core'
import introEn from './slides/intro-en'
import flowEn from './slides/flow-en'
import messages from './messages'

export default defineDeck({
  id: 'qa-fixture-partial-en',
  defaultLocale: 'zh-CN',
  locales: ['zh-CN', 'en'],
  messages,
  slides: [introEn, flowEn],
})

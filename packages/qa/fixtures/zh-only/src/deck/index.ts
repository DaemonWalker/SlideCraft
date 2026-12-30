import { defineDeck } from '@slidecraft/core'
import cover from './slides/cover'
import detail from './slides/detail'
import summary from './slides/summary'
import messages from './messages'

export default defineDeck({
  id: 'qa-fixture-zh-only',
  defaultLocale: 'zh-CN',
  locales: ['zh-CN'],
  messages,
  slides: [cover, detail, summary],
})

import { defineDeck } from '@slidecraft/core'
import intro from './slides/intro'
import diagram from './slides/diagram'
import messages from './messages'

export default defineDeck({
  id: 'external-minimal',
  defaultLocale: 'zh-CN',
  locales: ['zh-CN'],
  messages,
  slides: [intro, diagram],
})

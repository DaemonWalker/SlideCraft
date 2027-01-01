import { defineDeck } from '@slidecraft/core'
import healthy from './slides/healthy'
import tabOverflow from './slides/tab-overflow'
import stepOverflow from './slides/step-overflow'
import textClipped from './slides/text-clipped'
import svgOverlap from './slides/svg-overlap'
import messages from './messages'

export default defineDeck({
  id: 'qa-fixture-pr6-states',
  defaultLocale: 'zh-CN',
  locales: ['zh-CN'],
  messages,
  slides: [healthy, tabOverflow, stepOverflow, textClipped, svgOverlap],
})

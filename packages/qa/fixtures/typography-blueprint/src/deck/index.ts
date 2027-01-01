import { defineDeck } from '@slidecraft/core'
import codeKitchen from './slides/code-kitchen'
import requestAssets from './slides/request-assets'
import sequenceBp from './slides/sequence-bp'
import cycleTypewriter from './slides/cycle-typewriter'
import archWrap from './slides/arch-wrap'
import flowSteps from './slides/flow-steps'
import messages from './messages'

export default defineDeck({
  id: 'qa-fixture-typography-blueprint',
  theme: 'engineering-blueprint',
  defaultLocale: 'zh-CN',
  locales: ['zh-CN'],
  messages,
  slides: [codeKitchen, requestAssets, sequenceBp, cycleTypewriter, archWrap, flowSteps],
})

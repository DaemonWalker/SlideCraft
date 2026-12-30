import { defineDeck } from '../../core/define'
import slideCover from './slides/cover'
import slideCanvas from './slides/canvas'
import slideComponents from './slides/components'
import slideLibrary from './slides/library'
import slideDeveloperCode from './slides/developer-code'
import slideApiDesign from './slides/api-design'
import slideSystemDiagrams from './slides/system-diagrams'
import slideScaling from './slides/scaling'
import slideDelivery from './slides/delivery'
import messages from './messages'

export const demoDeck = defineDeck({
  id: 'demo',
  defaultLocale: 'zh-CN',
  locales: ['zh-CN', 'ja', 'en'],
  messages,
  slides: [
    slideCover,
    slideCanvas,
    slideComponents,
    slideLibrary,
    slideDeveloperCode,
    slideApiDesign,
    slideSystemDiagrams,
    slideScaling,
    slideDelivery,
  ],
})

export default demoDeck

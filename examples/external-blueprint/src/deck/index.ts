import { defineDeck } from '@slidecraft/core'
import slideCover from './slides/cover'
import slideAgenda from './slides/agenda'
import slideSection from './slides/section'
import slideConcept from './slides/concept'
import slideArchitecture from './slides/architecture'
import slideComparison from './slides/comparison'
import slideData from './slides/data'
import slideCode from './slides/code'
import slidePractice from './slides/practice'
import messages from './messages'

export const externalBlueprintDeck = defineDeck({
  id: 'blueprint',
  defaultLocale: 'zh-CN',
  locales: ['zh-CN', 'ja', 'en'],
  theme: 'engineering-blueprint',
  messages,
  slides: [
    slideCover,
    slideAgenda,
    slideSection,
    slideConcept,
    slideArchitecture,
    slideComparison,
    slideData,
    slideCode,
    slidePractice,
  ],
})

export default externalBlueprintDeck

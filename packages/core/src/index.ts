export { createSlideCraftApp } from './createSlideCraftApp'
export type { CreateSlideCraftAppOptions } from './createSlideCraftApp'

export { defineDeck, defineSlide } from './core/define'
export type { SlideInput } from './core/define'

export { default as Slide } from './core/Slide.vue'
export { default as SlideViewport } from './core/SlideViewport.vue'
export { useReducedMotion } from './core/useReducedMotion'

export * from './components'
export { default as DeckSlide } from './runtime/DeckSlide.vue'
export { useSlideI18n } from './runtime/useSlideI18n'

export {
  useI18n,
  useDeckContent,
  registerDeckMessages,
  registerMessages,
  getDeckDefaultLocale,
  getDeckLocales,
  getDeckMessageRoot,
} from './i18n'
export type { MessageTree } from './i18n'

export type {
  DeckDefinition,
  DeckMessages,
  DeckTheme,
  Locale,
  LocaleMessages,
  MessageValue,
  SlideContent,
  SlideDefinition,
  SlideDensity,
} from './core/types'

export type { StepItem, SemanticTone } from './components/types'
export type { ArchitectureEdge, ArchitectureNode, ArchitectureNodeIcon, ArchitectureNodeKind } from './components/content/ArchitectureDiagram.vue'
export type { CodeHighlightRange } from './components/content/CodeBlock.vue'
export type { DiffLine, DiffLineType } from './components/content/CodeDiff.vue'
export type { ConfigEntry } from './components/content/ConfigBlock.vue'
export type { CycleStep } from './components/content/CycleDiagram.vue'
export type { FlowItem } from './components/content/FlowDiagram.vue'
export type { HttpRequest, HttpResponse } from './components/content/RequestResponse.vue'
export type { SequenceMessage, SequenceParticipant } from './components/content/SequenceDiagram.vue'
export type { StepRevealChange, StepRevealStep } from './components/content/StepReveal.vue'
export type { TerminalEntry } from './components/content/TerminalBlock.vue'
export type { TimelineItem } from './components/content/Timeline.vue'
export type { ComparisonMetric } from './components/layout/ComparisonLayout.vue'
export type { ProcessStep } from './components/layout/ProcessLayout.vue'
export type { TabPanelItem } from './components/layout/TabPanel.vue'

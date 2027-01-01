import { reactive } from 'vue'
import type { InjectionKey } from 'vue'

export interface SlidePreviewDirective {
  slideId: string
  src: string
}

export interface PresenterInteractionFields {
  steps?: Record<string, number>
  activeTabs?: Record<string, string>
  preview?: SlidePreviewDirective | null
  previewSeq?: number
}

export interface AudienceInteractionTracker {
  steps: Record<string, number>
  activeTabs: Record<string, string>
  lastPreviewSeq?: number
}

export interface AudienceInteractionPatch {
  steps?: Record<string, number>
  activeTabs?: Record<string, string>
  hasPreview: boolean
  preview?: SlidePreviewDirective | null
  previewSeq?: number
}

export const buildTabInteractionKey = (slideId: string, groupKey: string): string => `${slideId}:${groupKey}`

export const clampStepValue = (value: unknown, stepCount: number): number => {
  const max = Number.isFinite(stepCount) && stepCount > 0 ? Math.trunc(stepCount) : 0
  const numeric = typeof value === 'number' && Number.isFinite(value) ? value : 0
  return Math.min(Math.max(Math.trunc(numeric), 0), max)
}

export const resolveStepRevealViewState = (
  currentStep: number,
  stepCount: number,
  prefersReducedMotion: boolean,
): { isInteractive: boolean; isComplete: boolean; currentIndex: number } => {
  const isInteractive = !prefersReducedMotion
  return {
    isInteractive,
    isComplete: !isInteractive || currentStep >= stepCount,
    currentIndex: isInteractive ? currentStep - 1 : -1,
  }
}

export const resolveControlledTabId = (
  candidate: string | undefined,
  items: Array<{ id: string }>,
): string | null => {
  if (typeof candidate !== 'string') return null
  return items.some((item) => item.id === candidate) ? candidate : null
}

export const createAudienceInteractionTracker = (): AudienceInteractionTracker => ({
  steps: {},
  activeTabs: {},
  lastPreviewSeq: undefined,
})

export const reduceAudienceInteractionState = (
  prev: AudienceInteractionTracker,
  incoming: PresenterInteractionFields,
): { tracker: AudienceInteractionTracker; patch: AudienceInteractionPatch } => {
  const nextSteps = { ...prev.steps }
  let stepsDelta: Record<string, number> | undefined
  if (incoming.steps !== undefined) {
    for (const [slideId, step] of Object.entries(incoming.steps)) {
      if (nextSteps[slideId] === step) continue
      nextSteps[slideId] = step
      if (!stepsDelta) stepsDelta = {}
      stepsDelta[slideId] = step
    }
  }

  const nextTabs = { ...prev.activeTabs }
  let tabsDelta: Record<string, string> | undefined
  if (incoming.activeTabs !== undefined) {
    for (const [key, id] of Object.entries(incoming.activeTabs)) {
      if (nextTabs[key] === id) continue
      nextTabs[key] = id
      if (!tabsDelta) tabsDelta = {}
      tabsDelta[key] = id
    }
  }

  let hasPreview = false
  let preview: SlidePreviewDirective | null | undefined
  let previewSeq: number | undefined
  let lastPreviewSeq = prev.lastPreviewSeq
  if (typeof incoming.previewSeq === 'number' && incoming.previewSeq !== prev.lastPreviewSeq) {
    lastPreviewSeq = incoming.previewSeq
    if (incoming.preview !== undefined) {
      hasPreview = true
      preview = incoming.preview ? { slideId: incoming.preview.slideId, src: incoming.preview.src } : null
      previewSeq = incoming.previewSeq
    }
  }

  return {
    tracker: {
      steps: nextSteps,
      activeTabs: nextTabs,
      ...(lastPreviewSeq !== undefined ? { lastPreviewSeq } : {}),
    },
    patch: {
      ...(stepsDelta ? { steps: stepsDelta } : {}),
      ...(tabsDelta ? { activeTabs: tabsDelta } : {}),
      hasPreview,
      ...(hasPreview ? { preview: preview ?? null, previewSeq: previewSeq ?? 0 } : {}),
    },
  }
}

export const createSlideInteractionStore = () => reactive({
  steps: {} as Record<string, number>,
  activeTabs: {} as Record<string, string>,
  preview: null as SlidePreviewDirective | null,
  previewSeq: 0,
  previewRevision: 0,
  setStep(slideId: string, step: number) {
    if (!slideId || typeof step !== 'number' || !Number.isFinite(step)) return
    this.steps[slideId] = Math.max(0, Math.trunc(step))
  },
  setActiveTab(key: string, id: string) {
    if (!key || typeof id !== 'string') return
    this.activeTabs[key] = id
  },
  openPreview(slideId: string, src: string) {
    if (!slideId || !src) return
    this.preview = { slideId, src }
    this.previewSeq += 1
    this.previewRevision += 1
  },
  closePreview(slideId?: string) {
    if (!this.preview) return
    if (slideId !== undefined && this.preview.slideId !== slideId) return
    this.preview = null
    this.previewSeq += 1
    this.previewRevision += 1
  },
  applyAudiencePatch(patch: AudienceInteractionPatch) {
    for (const [slideId, step] of Object.entries(patch.steps ?? {})) {
      this.steps[slideId] = step
    }
    for (const [key, id] of Object.entries(patch.activeTabs ?? {})) {
      this.activeTabs[key] = id
    }
    if (patch.hasPreview) {
      this.preview = patch.preview ? { slideId: patch.preview.slideId, src: patch.preview.src } : null
      if (typeof patch.previewSeq === 'number') this.previewSeq = patch.previewSeq
      this.previewRevision += 1
    }
  },
})

export type SlideInteractionStore = ReturnType<typeof createSlideInteractionStore>

export const slideInteractionKey: InjectionKey<SlideInteractionStore> = Symbol('slidecraft-slide-interaction')

<script setup lang="ts">
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { computed, inject, onActivated, onMounted, onUnmounted, ref, watch } from 'vue'
import { useReducedMotion } from '../../core/useReducedMotion'
import { useI18n } from '../../i18n'
import { slideContextKey } from '../../runtime/slideContext'
import {
  clampStepValue,
  resolveStepRevealViewState,
  slideInteractionKey,
} from '../../runtime/slideInteraction'
import type { StepItem } from '../types'

export interface StepRevealStep extends StepItem {}

export interface StepRevealChange {
  step: number
  direction: 'forward' | 'backward'
}

const props = withDefaults(defineProps<{
  steps: StepRevealStep[]
  activeStep?: number
  keyboard?: boolean
  showControls?: boolean
  restartOnEnter?: boolean
  ariaLabel?: string
}>(), {
  activeStep: 0,
  keyboard: true,
  showControls: true,
  restartOnEnter: true,
  ariaLabel: '',
})

const emit = defineEmits<{
  'update:activeStep': [step: number]
  change: [payload: StepRevealChange]
  finish: []
}>()

const { t } = useI18n()
const { prefersReducedMotion } = useReducedMotion()
const slideContext = inject(slideContextKey, null)
const interactionStore = inject(slideInteractionKey, null)

const clampStep = (value: number) => clampStepValue(value, props.steps.length)
const currentSlideStep = () => (
  slideContext?.slideId && interactionStore ? interactionStore.steps[slideContext.slideId] : undefined
)

const initialStep = clampStep(props.activeStep)
const currentStep = ref(initialStep)
const viewState = computed(() => resolveStepRevealViewState(currentStep.value, props.steps.length, prefersReducedMotion.value))
const isInteractive = computed(() => viewState.value.isInteractive)
const isComplete = computed(() => viewState.value.isComplete)
const currentIndex = computed(() => viewState.value.currentIndex)

const writeStoreStep = (target: number) => {
  if (slideContext?.slideId && interactionStore) interactionStore.setStep(slideContext.slideId, target)
}

const setStep = (value: number, direction: 'forward' | 'backward', notify = true) => {
  const target = clampStep(value)
  if (target === currentStep.value) {
    writeStoreStep(target)
    return false
  }
  currentStep.value = target
  writeStoreStep(target)
  if (notify) {
    emit('update:activeStep', target)
    emit('change', { step: target, direction })
  }
  return true
}

const nextStep = () => {
  if (!isInteractive.value || !props.steps.length) return false
  if (currentStep.value >= props.steps.length) {
    emit('finish')
    return false
  }
  return setStep(currentStep.value + 1, 'forward')
}

const previousStep = () => {
  if (!isInteractive.value || currentStep.value <= 0) return false
  return setStep(currentStep.value - 1, 'backward')
}

const reset = () => {
  setStep(initialStep, currentStep.value > initialStep ? 'backward' : 'forward')
}

const onKeydown = (event: KeyboardEvent) => {
  if (!props.keyboard || !isInteractive.value || event.defaultPrevented) return
  if (event.altKey || event.ctrlKey || event.metaKey) return
  if (document.querySelector('dialog[open]')) return

  const target = event.target
  if (target instanceof HTMLElement) {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable) return
    if (event.key === ' ' && target.closest('button')) return
  }

  if (['ArrowRight', 'ArrowDown', ' ', 'PageDown'].includes(event.key)) {
    if (nextStep()) {
      event.preventDefault()
      event.stopPropagation()
    }
  } else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(event.key)) {
    if (previousStep()) {
      event.preventDefault()
      event.stopPropagation()
    }
  }
}

watch(() => props.activeStep, (value) => {
  currentStep.value = clampStep(value)
  writeStoreStep(currentStep.value)
})

watch(currentSlideStep, (value) => {
  if (typeof value !== 'number') return
  const target = clampStep(value)
  if (target === currentStep.value) return
  currentStep.value = target
  emit('update:activeStep', target)
})

watch(() => props.steps.length, () => {
  currentStep.value = clampStep(currentStep.value)
})

onMounted(() => {
  if (props.restartOnEnter) currentStep.value = initialStep
  document.addEventListener('keydown', onKeydown, true)
})

onActivated(() => {
  if (props.restartOnEnter) reset()
})

onUnmounted(() => {
  document.removeEventListener('keydown', onKeydown, true)
})

defineExpose({ next: nextStep, previous: previousStep, reset })
</script>

<template>
  <section class="step-reveal" :aria-label="ariaLabel || undefined">
    <div v-if="$slots.before" class="step-reveal__before"><slot name="before" /></div>

    <ol v-if="steps.length" class="step-reveal__steps">
      <li
        v-for="(step, index) in steps"
        :key="`${step.title}-${index}`"
        class="step-reveal__step"
        :class="{
          'step-reveal__step--visible': isComplete || index < currentStep,
          'step-reveal__step--current': index === currentIndex,
        }"
        :aria-current="index === currentIndex ? 'step' : undefined"
      >
        <slot :step="step" :index="index" :active="isComplete || index < currentStep">
          <span class="step-reveal__number" aria-hidden="true">{{ String(index + 1).padStart(2, '0') }}</span>
          <div class="step-reveal__content">
            <strong class="step-reveal__title">{{ step.title }}</strong>
            <p v-if="step.description" class="step-reveal__description">{{ step.description }}</p>
          </div>
        </slot>
      </li>
    </ol>

    <div
      v-if="$slots.after"
      class="step-reveal__after"
      :class="{ 'step-reveal__after--visible': isComplete }"
    >
      <slot name="after" />
    </div>

    <div v-if="showControls && steps.length && isInteractive" class="step-reveal__controls">
      <button
        type="button"
        class="step-reveal__button"
        :disabled="currentStep <= 0"
        :aria-label="t('app.stepReveal.previous')"
        @click="previousStep"
      >
        <ChevronLeft :size="20" aria-hidden="true" />
        <span>{{ t('app.stepReveal.previous') }}</span>
      </button>
      <span class="step-reveal__progress" aria-hidden="true">{{ currentStep }} / {{ steps.length }}</span>
      <span class="step-reveal__sr-only" role="status">
        {{ t('app.stepReveal.status', { current: currentStep, total: steps.length }) }}
      </span>
      <button
        type="button"
        class="step-reveal__button step-reveal__button--primary"
        :aria-label="t('app.stepReveal.next')"
        @click="nextStep"
      >
        <span>{{ t('app.stepReveal.next') }}</span>
        <ChevronRight :size="20" aria-hidden="true" />
      </button>
    </div>
  </section>
</template>

<style scoped>
.step-reveal {
  display: flex;
  width: 100%;
  min-width: 0;
  flex-direction: column;
  gap: 22px;
}

.step-reveal__before {
  color: var(--panel-ink);
  font-size: 24px;
  font-weight: 600;
  line-height: 1.45;
}

.step-reveal__steps {
  display: grid;
  gap: 16px;
  list-style: none;
}

.step-reveal__step {
  display: flex;
  min-width: 0;
  align-items: flex-start;
  gap: 18px;
  padding: 20px 24px;
  border: 1px solid var(--panel-border);
  border-radius: var(--radius-panel);
  background: var(--panel-muted-bg);
  opacity: 0;
  visibility: hidden;
  transform: translateY(14px);
  transition: opacity 260ms ease-out, transform 260ms ease-out, border-color 260ms ease-out, background-color 260ms ease-out, visibility 0s linear 260ms;
}

.step-reveal__step--visible {
  opacity: 1;
  visibility: visible;
  transform: translateY(0);
  transition: opacity 260ms ease-out, transform 260ms ease-out, border-color 260ms ease-out, background-color 260ms ease-out, visibility 0s;
}

.step-reveal__step--current {
  border-color: var(--panel-accent);
  background: var(--panel-active-bg);
  box-shadow: inset 4px 0 0 var(--panel-accent);
}

.step-reveal__number {
  flex: none;
  padding: 3px 10px;
  border-radius: 999px;
  color: var(--panel-on-accent);
  background: var(--panel-accent);
  font-family: var(--font-code);
  font-size: 18px;
  font-weight: 700;
  line-height: 1.6;
}

.step-reveal__content {
  min-width: 0;
}

.step-reveal__title {
  display: block;
  color: var(--panel-ink);
  font-size: 25px;
  line-height: 1.35;
}

.step-reveal__description {
  margin-top: 6px;
  color: var(--panel-muted-ink);
  font-size: 20px;
  line-height: 1.5;
}

.step-reveal__after {
  padding: 20px 26px;
  border: 1px solid var(--panel-border);
  border-radius: var(--radius-panel);
  color: var(--panel-muted-ink);
  background: var(--panel-muted-bg);
  font-size: 21px;
  line-height: 1.55;
  opacity: 0;
  visibility: hidden;
  transform: translateY(10px);
  transition: opacity 280ms ease-out, transform 280ms ease-out, visibility 0s linear 280ms;
}

.step-reveal__after--visible {
  opacity: 1;
  visibility: visible;
  transform: translateY(0);
  transition: opacity 280ms ease-out, transform 280ms ease-out, visibility 0s;
}

.step-reveal__controls {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 14px;
}

.step-reveal__button {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 18px;
  border: 1px solid var(--panel-control-border);
  border-radius: var(--radius-control);
  color: var(--panel-ink);
  background: var(--panel-bg);
  font-size: 20px;
  font-weight: 600;
}

.step-reveal__button:hover:not(:disabled) {
  border-color: var(--panel-accent);
  color: var(--panel-accent);
}

.step-reveal__button--primary {
  border-color: var(--panel-accent);
  color: var(--panel-on-accent);
  background: var(--panel-accent);
}

.step-reveal__button--primary:hover:not(:disabled) {
  color: var(--panel-on-accent);
  background: var(--panel-accent);
  filter: brightness(0.94);
}

.step-reveal__progress {
  min-width: 64px;
  color: var(--panel-muted-ink);
  font-family: var(--font-code);
  font-size: 18px;
  text-align: center;
}

.step-reveal__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

@media (prefers-reduced-motion: reduce) {
  .step-reveal__step,
  .step-reveal__after {
    opacity: 1;
    visibility: visible;
    transform: none;
  }

  .step-reveal__controls {
    display: none;
  }
}
</style>

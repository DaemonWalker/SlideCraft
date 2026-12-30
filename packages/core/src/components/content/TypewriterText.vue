<script setup lang="ts">
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, ref, watch } from 'vue'
import { useReducedMotion } from '../../core/useReducedMotion'

const props = withDefaults(defineProps<{
  tokens: string[]
  speed?: number
  startDelay?: number
  loop?: boolean
  loopDelay?: number
  highlightLatest?: boolean
  cursor?: boolean
  autoPlay?: boolean
  ariaLabel?: string
}>(), {
  speed: 260,
  startDelay: 400,
  loop: true,
  loopDelay: 1600,
  highlightLatest: true,
  cursor: false,
  autoPlay: true,
  ariaLabel: '',
})

const emit = defineEmits<{
  'update:progress': [count: number]
  cycle: []
}>()

const { prefersReducedMotion } = useReducedMotion()

const progress = ref(props.autoPlay ? 0 : props.tokens.length)
const isPlaying = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
let resumeAction: (() => void) | undefined
let resumeDelay = 0
let startedAt = 0
let pausedByVisibility = false

const fullText = computed(() => props.ariaLabel || props.tokens.join(''))
const latestIndex = computed(() => (
  props.highlightLatest && isPlaying.value && progress.value > 0 ? progress.value - 1 : -1
))
const showCursor = computed(() => (
  props.cursor && !prefersReducedMotion.value && (isPlaying.value || progress.value < props.tokens.length)
))

const clearTimer = () => {
  if (timer !== undefined) {
    clearTimeout(timer)
    timer = undefined
  }
}

const schedule = (callback: () => void, delay: number) => {
  clearTimer()
  resumeAction = callback
  resumeDelay = Math.max(0, delay)
  startedAt = Date.now()
  timer = setTimeout(() => {
    timer = undefined
    resumeAction = undefined
    callback()
  }, resumeDelay)
}

const pauseTimer = () => {
  if (timer === undefined || !resumeAction) return
  const remaining = Math.max(0, resumeDelay - (Date.now() - startedAt))
  clearTimer()
  resumeDelay = remaining
}

const resumeTimer = () => {
  if (timer !== undefined || !resumeAction || !isPlaying.value) return
  schedule(resumeAction, resumeDelay)
}

const setProgress = (value: number) => {
  const next = Math.min(Math.max(value, 0), props.tokens.length)
  if (next === progress.value) return
  progress.value = next
  emit('update:progress', next)
}

const revealNext = () => {
  if (!isPlaying.value) return
  if (!props.tokens.length || prefersReducedMotion.value) {
    isPlaying.value = false
    setProgress(props.tokens.length)
    return
  }

  if (progress.value < props.tokens.length) {
    setProgress(progress.value + 1)
  }

  if (progress.value >= props.tokens.length) {
    emit('cycle')
    if (props.loop) {
      schedule(() => {
        setProgress(0)
        schedule(revealNext, props.speed)
      }, props.loopDelay)
    } else {
      schedule(() => {
        isPlaying.value = false
      }, Math.max(400, props.speed))
    }
    return
  }

  schedule(revealNext, props.speed)
}

const play = () => {
  if (prefersReducedMotion.value || !props.tokens.length) {
    clearTimer()
    isPlaying.value = false
    setProgress(props.tokens.length)
    return
  }
  if (isPlaying.value) return
  if (resumeAction && progress.value > 0) {
    isPlaying.value = true
    resumeTimer()
    return
  }
  if (progress.value >= props.tokens.length) setProgress(0)
  isPlaying.value = true
  schedule(revealNext, progress.value === 0 ? props.startDelay : props.speed)
}

const pause = () => {
  isPlaying.value = false
  pausedByVisibility = false
  pauseTimer()
}

const reset = () => {
  clearTimer()
  resumeAction = undefined
  pausedByVisibility = false
  isPlaying.value = false
  setProgress(0)
  if (props.autoPlay) play()
}

const onVisibilityChange = () => {
  if (document.hidden) {
    pausedByVisibility = isPlaying.value && timer !== undefined
    pauseTimer()
  } else if (pausedByVisibility) {
    pausedByVisibility = false
    resumeTimer()
  }
}

watch(prefersReducedMotion, (reduced) => {
  if (reduced) {
    clearTimer()
    resumeAction = undefined
    isPlaying.value = false
    setProgress(props.tokens.length)
  } else {
    reset()
  }
})

const showFullStatic = () => {
  clearTimer()
  resumeAction = undefined
  pausedByVisibility = false
  isPlaying.value = false
  setProgress(props.tokens.length)
}

watch(() => props.tokens, () => {
  if (props.autoPlay) reset()
  else showFullStatic()
})

watch(() => props.autoPlay, (enabled) => {
  if (enabled) play()
  else showFullStatic()
})

onMounted(() => {
  document.addEventListener('visibilitychange', onVisibilityChange)
  if (prefersReducedMotion.value || !props.autoPlay) {
    setProgress(props.tokens.length)
  } else {
    play()
  }
})

onActivated(() => {
  if (prefersReducedMotion.value || !props.autoPlay) {
    showFullStatic()
  } else {
    reset()
  }
})

onDeactivated(() => {
  pauseTimer()
})

onUnmounted(() => {
  clearTimer()
  document.removeEventListener('visibilitychange', onVisibilityChange)
})

defineExpose({ play, pause, reset })
</script>

<template>
  <section class="typewriter-text">
    <div v-if="$slots.label" class="typewriter-text__label"><slot name="label" /></div>

    <div class="typewriter-text__stage">
      <span class="typewriter-text__sr-only">{{ fullText }}</span>
      <p class="typewriter-text__sentence" aria-hidden="true">
        <span
          v-for="(token, index) in tokens"
          :key="index"
          class="typewriter-text__token"
          :class="{
            'typewriter-text__token--visible': index < progress,
            'typewriter-text__token--latest': index === latestIndex,
          }"
        ><span
          v-if="showCursor && progress === 0 && index === 0"
          class="typewriter-text__cursor"
        ></span>{{ token }}<span
          v-if="showCursor && index === progress - 1"
          class="typewriter-text__cursor"
        ></span></span><span
          v-if="showCursor && !tokens.length"
          class="typewriter-text__cursor"
        ></span>
      </p>
    </div>

    <div v-if="$slots.default" class="typewriter-text__note"><slot /></div>
  </section>
</template>

<style scoped>
.typewriter-text {
  display: flex;
  width: 100%;
  min-width: 0;
  flex-direction: column;
  gap: 16px;
}

.typewriter-text__label {
  color: var(--ink-muted);
  font-size: 20px;
  font-weight: 600;
  line-height: 1.45;
}

.typewriter-text__stage {
  min-width: 0;
  padding: 26px 32px;
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--surface-muted);
}

.typewriter-text__sentence {
  color: var(--ink);
  font-size: 34px;
  font-weight: 600;
  line-height: 1.65;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.typewriter-text__token {
  border-radius: 6px;
  opacity: 0;
  transition: opacity 180ms ease-out, background-color 240ms ease-out, color 240ms ease-out, box-shadow 240ms ease-out;
}

.typewriter-text__token--visible {
  opacity: 1;
}

.typewriter-text__token--latest {
  color: var(--accent);
  background: var(--surface-highlight);
  box-shadow: 0 0 0 4px var(--surface-highlight);
}

.typewriter-text__cursor {
  display: inline-block;
  width: 3px;
  height: 0.95em;
  margin: 0 3px;
  vertical-align: -0.12em;
  background: var(--accent);
  animation: typewriter-cursor-blink 1s step-end infinite;
}

.typewriter-text__note {
  color: var(--ink-muted);
  font-size: 19px;
  line-height: 1.55;
}

.typewriter-text__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

:global(.slide--dark .typewriter-text__label),
:global(.slide--dark .typewriter-text__note) {
  color: var(--on-dark-muted);
}

:global(.slide--dark .typewriter-text__stage) {
  border-color: var(--line-dark);
  background: var(--surface-dark);
}

:global(.slide--dark .typewriter-text__sentence) {
  color: var(--on-dark);
}

:global(.slide--dark .typewriter-text__token--latest) {
  color: var(--accent-on-dark);
}

:global(.slide--dark .typewriter-text__cursor) {
  background: var(--accent-on-dark);
}

@keyframes typewriter-cursor-blink {
  50% {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .typewriter-text__token {
    opacity: 1;
    transition: none;
  }

  .typewriter-text__cursor {
    display: none;
  }
}
</style>

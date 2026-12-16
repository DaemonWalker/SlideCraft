<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight, Clock3, Presentation, X } from '@lucide/vue'
import LanguagePicker from '../components/LanguagePicker.vue'
import SlideViewport from './SlideViewport.vue'
import type { DeckDefinition, SlideDefinition } from './types'
import { useI18n } from '../i18n'

const props = defineProps<{
  deck: DeckDefinition
  currentIndex: number
  currentSlide: SlideDefinition
  nextSlide?: SlideDefinition
  canGoPrevious: boolean
  canGoNext: boolean
  audienceConnected: boolean
}>()

const emit = defineEmits<{
  previous: []
  next: []
  exit: []
}>()

const { locale, t } = useI18n()
const slideTitle = (slide: SlideDefinition) => t(`deck.slides.${slide.id}.title`)
const slideSection = (slide: SlideDefinition) => t(`deck.slides.${slide.id}.section`)
const slideNotes = (slide: SlideDefinition) => t(`deck.slides.${slide.id}.notes`)

const startedAt = Date.now()
const now = ref(Date.now())
const slideElapsedById = ref<Record<string, number>>({})
let slideStartedAt = Date.now()
let timer: ReturnType<typeof setInterval> | undefined

const currentTime = computed(() => new Date(now.value).toLocaleTimeString(locale.value, {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
}))

const formatDuration = (milliseconds: number) => {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const pad = (value: number) => String(value).padStart(2, '0')
  return hours > 0
    ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
    : `${pad(minutes)}:${pad(seconds)}`
}

const elapsed = computed(() => formatDuration(now.value - startedAt))
const slideElapsed = computed(() => formatDuration(
  (slideElapsedById.value[props.currentSlide.id] ?? 0) + now.value - slideStartedAt,
))

watch(() => props.currentSlide.id, (id, previousId) => {
  const timestamp = Date.now()
  slideElapsedById.value[id] ??= 0
  slideElapsedById.value[previousId] = (slideElapsedById.value[previousId] ?? 0)
    + Math.max(0, timestamp - slideStartedAt)
  slideStartedAt = timestamp
  now.value = timestamp
})

onMounted(() => {
  timer = setInterval(() => {
    now.value = Date.now()
  }, 1000)
})

onUnmounted(() => {
  if (timer !== undefined) clearInterval(timer)
})
</script>

<template>
  <div class="presenter-shell">
    <header class="presenter-header">
      <div class="presenter-brand">
        <Presentation :size="24" aria-hidden="true" />
        <div>
          <strong>{{ t('app.presenter.title') }}</strong>
          <span>{{ t('deck.title') }}</span>
        </div>
      </div>
      <div class="presenter-header__actions">
        <span
          class="connection-status"
          :class="{ 'connection-status--connected': props.audienceConnected }"
          role="status"
        >
          <span class="connection-status__dot" aria-hidden="true"></span>
          {{ props.audienceConnected ? t('app.presenter.connected') : t('app.presenter.connecting') }}
        </span>
        <div class="presenter-clock">
          <Clock3 :size="16" aria-hidden="true" />
          <span>{{ t('app.presenter.currentTime') }}</span>
          <time :aria-label="t('app.presenter.currentTime')">{{ currentTime }}</time>
        </div>
        <div class="presenter-timer">
          <span>{{ t('app.presenter.elapsed') }}</span>
          <time :aria-label="t('app.presenter.elapsed')">{{ elapsed }}</time>
        </div>
        <div class="presenter-slide-timer">
          <span>{{ t('app.presenter.slideElapsed') }}</span>
          <time :aria-label="t('app.presenter.slideElapsed')">{{ slideElapsed }}</time>
        </div>
        <LanguagePicker />
        <button class="presenter-exit" type="button" @click="emit('exit')">
          <X :size="18" aria-hidden="true" />
          {{ t('app.presenter.exit') }}
        </button>
      </div>
    </header>

    <main class="presenter-main">
      <section class="current-slide" :aria-label="t('app.presenter.currentSlide')">
        <div class="slide-heading">
          <span>{{ t('app.presenter.currentSlide') }}</span>
          <strong>{{ slideTitle(props.currentSlide) }}</strong>
          <em>{{ slideSection(props.currentSlide) }}</em>
        </div>
        <div class="slide-stage">
          <SlideViewport>
            <component :is="props.currentSlide.component" :key="props.currentSlide.id" />
          </SlideViewport>
        </div>
      </section>

      <aside class="presenter-side">
        <section class="next-slide" :aria-label="t('app.presenter.nextSlide')">
          <div class="slide-heading slide-heading--compact">
            <span>{{ t('app.presenter.nextSlide') }}</span>
            <strong v-if="props.nextSlide">{{ slideTitle(props.nextSlide) }}</strong>
          </div>
          <div class="next-slide__stage">
            <SlideViewport v-if="props.nextSlide">
              <component :is="props.nextSlide.component" :key="props.nextSlide.id" />
            </SlideViewport>
            <p v-else>{{ t('app.presenter.noNextSlide') }}</p>
          </div>
        </section>

        <section class="speaker-notes" :aria-label="t('app.notesTitle')">
          <h2>{{ t('app.notesTitle') }}</h2>
          <p>{{ slideNotes(props.currentSlide) || t('app.noNotes') }}</p>
        </section>
      </aside>
    </main>

    <footer class="presenter-footer" :aria-label="t('app.navigationLabel')">
      <button type="button" :disabled="!props.canGoPrevious" @click="emit('previous')">
        <ChevronLeft :size="20" aria-hidden="true" />
        {{ t('app.previous') }}
      </button>
      <span class="presenter-counter">
        <strong>{{ props.currentIndex + 1 }}</strong>
        <span>/</span>
        {{ props.deck.slides.length }}
      </span>
      <button type="button" :disabled="!props.canGoNext" @click="emit('next')">
        {{ t('app.next') }}
        <ChevronRight :size="20" aria-hidden="true" />
      </button>
      <span class="presenter-hint">{{ t('app.presenter.keyboardHint') }}</span>
    </footer>
  </div>
</template>

<style scoped>
.presenter-shell {
  display: grid;
  width: 100%;
  height: 100dvh;
  grid-template-rows: 64px minmax(0, 1fr) 64px;
  overflow: hidden;
  background: var(--surface-app);
}

.presenter-header {
  z-index: 2;
  display: flex;
  min-width: 0;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 0 22px;
  border-bottom: 1px solid var(--line);
  background: var(--surface-slide);
}

.presenter-brand,
.presenter-header__actions,
.presenter-clock,
.presenter-timer,
.presenter-slide-timer,
.presenter-exit,
.connection-status {
  display: flex;
  align-items: center;
}

.presenter-brand {
  min-width: 0;
  gap: 12px;
  color: var(--accent);
}

.presenter-brand > div {
  display: grid;
  min-width: 0;
}

.presenter-brand strong {
  color: var(--ink);
  font-size: 16px;
  line-height: 1.3;
}

.presenter-brand span {
  overflow: hidden;
  color: var(--ink-muted);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.presenter-header__actions {
  flex: none;
  gap: 14px;
}

.connection-status {
  gap: 7px;
  color: var(--ink-muted);
  font-size: 12px;
  white-space: nowrap;
}

.connection-status__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--warning);
}

.connection-status--connected {
  color: var(--success);
}

.connection-status--connected .connection-status__dot {
  background: var(--success);
}

.presenter-clock,
.presenter-timer,
.presenter-slide-timer {
  gap: 8px;
  padding-left: 14px;
  border-left: 1px solid var(--line);
  color: var(--ink-muted);
  font-size: 12px;
  white-space: nowrap;
}

.presenter-clock time,
.presenter-timer time,
.presenter-slide-timer time {
  color: var(--ink);
  font-family: var(--font-code);
  font-size: 17px;
  font-weight: 700;
}

.presenter-exit {
  min-height: 40px;
  gap: 6px;
  padding: 6px 12px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-control);
  color: var(--ink);
  font-size: 13px;
  font-weight: 600;
}

.presenter-exit:hover {
  border-color: var(--danger);
  color: var(--danger);
}

.presenter-main {
  display: grid;
  min-width: 0;
  min-height: 0;
  grid-template-columns: minmax(0, 1.85fr) minmax(280px, 1fr);
  gap: 18px;
  padding: 18px 22px;
}

.current-slide,
.presenter-side,
.next-slide,
.speaker-notes {
  min-width: 0;
  min-height: 0;
}

.current-slide {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: 10px;
}

.slide-heading {
  display: flex;
  min-width: 0;
  align-items: baseline;
  gap: 10px;
}

.slide-heading > span {
  flex: none;
  color: var(--accent);
  font-size: 12px;
  font-weight: 700;
}

.slide-heading > strong {
  overflow: hidden;
  color: var(--ink);
  font-size: 15px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.slide-heading > em {
  margin-left: auto;
  color: var(--ink-muted);
  font-size: 12px;
  font-style: normal;
  white-space: nowrap;
}

.slide-stage,
.next-slide__stage {
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  border-radius: var(--radius-panel);
  background: var(--surface-dark);
}

.slide-stage {
  padding: 12px;
}

.slide-heading--compact {
  display: grid;
  gap: 2px;
}

.slide-heading--compact strong {
  font-size: 13px;
}

.presenter-side {
  display: grid;
  grid-template-rows: minmax(150px, 0.9fr) minmax(140px, 1.1fr);
  gap: 16px;
}

.next-slide {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: 8px;
}

.next-slide__stage {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 8px;
}

.next-slide__stage > p {
  padding: 16px;
  color: var(--on-dark-muted);
  font-size: 13px;
  text-align: center;
}

.speaker-notes {
  overflow: auto;
  padding: 16px 18px;
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--surface-slide);
}

.speaker-notes h2 {
  margin-bottom: 10px;
  color: var(--accent);
  font-size: 13px;
}

.speaker-notes p {
  color: var(--ink);
  font-size: 16px;
  line-height: 1.75;
  white-space: pre-line;
}

.presenter-footer {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
  padding: 0 22px;
  border-top: 1px solid var(--line);
  background: var(--surface-slide);
}

.presenter-footer > button {
  display: inline-flex;
  min-width: 118px;
  min-height: 42px;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 6px 14px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-control);
  color: var(--ink);
  font-size: 13px;
  font-weight: 600;
}

.presenter-footer > button:last-of-type {
  border-color: var(--accent);
  color: var(--on-dark);
  background: var(--accent);
}

.presenter-footer > button:hover:not(:disabled) {
  border-color: var(--accent);
  color: var(--accent);
  background: var(--surface-accent);
}

.presenter-footer > button:last-of-type:hover:not(:disabled) {
  color: var(--on-dark);
  background: var(--accent);
  filter: brightness(0.94);
}

.presenter-counter {
  display: flex;
  min-width: 78px;
  align-items: baseline;
  justify-content: center;
  gap: 6px;
  color: var(--ink-muted);
  font-family: var(--font-code);
  font-size: 13px;
}

.presenter-counter strong {
  color: var(--ink);
  font-size: 20px;
}

.presenter-hint {
  position: absolute;
  right: 22px;
  color: var(--ink-muted);
  font-size: 12px;
}

@media (max-width: 1100px) {
  .connection-status,
  .presenter-clock > span,
  .presenter-timer > span,
  .presenter-slide-timer > span {
    display: none;
  }

  .presenter-main {
    grid-template-columns: minmax(0, 1.6fr) minmax(250px, 1fr);
  }

  .presenter-hint {
    display: none;
  }
}

@media (max-width: 760px) {
  .presenter-shell {
    grid-template-rows: 56px minmax(0, 1fr) 58px;
  }

  .presenter-header {
    padding: 0 12px;
  }

  .presenter-brand > div,
  .presenter-clock > svg {
    display: none;
  }

  .presenter-header__actions {
    gap: 6px;
  }

  .presenter-clock,
  .presenter-timer,
  .presenter-slide-timer {
    gap: 4px;
    padding-left: 6px;
  }

  .presenter-clock time,
  .presenter-timer time,
  .presenter-slide-timer time {
    font-size: 15px;
  }

  .presenter-exit {
    padding: 6px 8px;
    font-size: 0;
  }

  .presenter-main {
    grid-template-columns: minmax(0, 1.4fr) minmax(200px, 1fr);
    gap: 10px;
    padding: 10px 12px;
  }

  .speaker-notes p {
    font-size: 13px;
  }

  .presenter-footer > button {
    min-width: 96px;
  }
}
</style>

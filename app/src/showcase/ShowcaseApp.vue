<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Check, ChevronLeft, ChevronRight, Copy, ExternalLink, GitBranch, Layers, Search, X } from '@lucide/vue'
import { DeckSlide, LanguagePicker, SlideViewport, registerDeckMessages, useI18n } from '@slidecraft/core'
import type { SlideDefinition } from '@slidecraft/core'
import { blueprintDeck } from '../../../decks/blueprint'
import ComponentExample from './ComponentExample.vue'
import { componentCatalog, componentCategories, findComponent } from './catalog'
import type { ComponentCategory } from './catalog'

const repositoryUrl = 'https://github.com/DaemonWalker/SlideCraft'

const { locale, t } = useI18n()
const query = ref('')
const copiedKind = ref('')
const failedKind = ref('')
const exampleFlowVariants = ['unified', 'panels'] as const
const exampleFlowDirections = ['horizontal', 'vertical'] as const
const exampleFlowVariant = ref<(typeof exampleFlowVariants)[number]>('unified')
const exampleFlowDirection = ref<(typeof exampleFlowDirections)[number]>('horizontal')
const exampleFlowShowInput = ref(true)
const exampleFlowShowArrows = ref(true)
let copyTimer: ReturnType<typeof setTimeout> | undefined

const idFromHash = () => {
  const match = window.location.hash.match(/^#\/components\/([a-z0-9-]+)$/)
  return match && findComponent(match[1]) ? match[1] : undefined
}

type ShowcaseView = 'components' | 'blueprint'

const blueprintHashMatch = (hash: string) => hash.match(/^#\/blueprint(?:\/([a-z0-9-]+))?$/)
const blueprintSlideFromHash = () => {
  const match = blueprintHashMatch(window.location.hash)
  return match ? blueprintDeck.slides.find((slide) => slide.id === match[1]) ?? blueprintDeck.slides[0] : undefined
}

registerDeckMessages(blueprintDeck)

const initialBlueprintSlide = blueprintSlideFromHash()
const activeView = ref<ShowcaseView>(initialBlueprintSlide ? 'blueprint' : 'components')
const selectedId = ref(idFromHash() ?? componentCatalog[0].id)
const selectedSlideId = ref(initialBlueprintSlide?.id ?? blueprintDeck.slides[0].id)
const selected = computed(() => findComponent(selectedId.value) ?? componentCatalog[0])
const selectedIndex = computed(() => componentCatalog.findIndex((item) => item.id === selected.value.id))
const previousComponent = computed(() => componentCatalog[(selectedIndex.value - 1 + componentCatalog.length) % componentCatalog.length])
const nextComponent = computed(() => componentCatalog[(selectedIndex.value + 1) % componentCatalog.length])
const sourceUrl = computed(() => `${repositoryUrl}/blob/main/app/src/components/${selected.value.source}`)
const usageCode = computed(() => {
  if (selected.value.id !== 'example-flow') return selected.value.code
  const direction = exampleFlowDirection.value === 'vertical' ? '\n  direction="vertical"' : ''
  const arrows = exampleFlowVariant.value === 'unified' && !exampleFlowShowArrows.value
    ? '\n  :show-arrows="false"'
    : ''
  const input = exampleFlowShowInput.value
    ? '\n  :input-code="input"\n  input-language="json"\n  input-caption="Input"'
    : ''
  return selected.value.code.replace(
    '<ExampleFlow\n',
    `<ExampleFlow\n  variant="${exampleFlowVariant.value}"${direction}${arrows}${input}\n`,
  )
})
const normalizedQuery = computed(() => query.value.trim().toLocaleLowerCase())
const filteredComponents = computed(() => componentCatalog.filter((item) => {
  if (!normalizedQuery.value) return true
  const description = t(`showcase.components.${item.id}`)
  return `${item.name} ${description}`.toLocaleLowerCase().includes(normalizedQuery.value)
}))

const componentsInCategory = (category: ComponentCategory) => {
  return filteredComponents.value.filter((item) => item.category === category)
}

const blueprintDefaultLocale = blueprintDeck.defaultLocale ?? 'zh-CN'
const selectedBlueprintSlide = computed(() =>
  blueprintDeck.slides.find((slide) => slide.id === selectedSlideId.value) ?? blueprintDeck.slides[0],
)
const blueprintSlideIndex = computed(() =>
  blueprintDeck.slides.findIndex((slide) => slide.id === selectedBlueprintSlide.value.id),
)
const previousBlueprintSlide = computed(() =>
  blueprintDeck.slides[(blueprintSlideIndex.value - 1 + blueprintDeck.slides.length) % blueprintDeck.slides.length],
)
const nextBlueprintSlide = computed(() =>
  blueprintDeck.slides[(blueprintSlideIndex.value + 1) % blueprintDeck.slides.length],
)
const blueprintSlideTitle = (slide: SlideDefinition) =>
  slide.content[locale.value]?.title ?? slide.content[blueprintDefaultLocale]?.title ?? slide.id
const selectedBlueprintTitle = computed(() => blueprintSlideTitle(selectedBlueprintSlide.value))
const selectedBlueprintNotes = computed(() =>
  selectedBlueprintSlide.value.content[locale.value]?.notes
  ?? selectedBlueprintSlide.value.content[blueprintDefaultLocale]?.notes
  ?? '',
)
const selectedBlueprintSourceUrl = computed(() =>
  `${repositoryUrl}/blob/main/decks/blueprint/slides/${selectedBlueprintSlide.value.id}/Slide.vue`,
)
const blueprintRepositoryUrl = `${repositoryUrl}/tree/main/decks/blueprint`
const blueprintUsageCode = `import { defineDeck } from '@slidecraft/core'
import slideCover from './slides/cover'
import messages from './messages'

export default defineDeck({
  id: 'blueprint',
  theme: 'engineering-blueprint',
  defaultLocale: 'zh-CN',
  locales: ['zh-CN', 'ja', 'en'],
  messages,
  slides: [slideCover],
})`

const updateTitle = () => {
  const pageName = activeView.value === 'blueprint' ? selectedBlueprintTitle.value : selected.value.name
  document.title = `${pageName} · SlideCraft ${t('showcase.title')}`
}

const syncFromHash = () => {
  const blueprintSlide = blueprintSlideFromHash()
  activeView.value = blueprintSlide ? 'blueprint' : 'components'
  if (blueprintSlide) selectedSlideId.value = blueprintSlide.id
  else selectedId.value = idFromHash() ?? componentCatalog[0].id
}

const selectComponent = (id: string) => {
  const changed = activeView.value !== 'components' || id !== selectedId.value
  activeView.value = 'components'
  selectedId.value = id
  if (changed) window.history.pushState(null, '', `#/components/${id}`)
}

const selectBlueprintSlide = (id: string) => {
  const changed = activeView.value !== 'blueprint' || id !== selectedSlideId.value
  activeView.value = 'blueprint'
  selectedSlideId.value = id
  if (changed) window.history.pushState(null, '', `#/blueprint/${id}`)
}

const selectView = (view: ShowcaseView) => {
  if (view === activeView.value) return
  if (view === 'blueprint') selectBlueprintSlide(selectedSlideId.value)
  else selectComponent(selectedId.value)
}

const copyCurrentLink = () => copyText(window.location.href, 'link')

const copyText = async (text: string, kind: 'code' | 'link') => {
  if (copyTimer) clearTimeout(copyTimer)
  failedKind.value = ''
  try {
    await navigator.clipboard.writeText(text)
    copiedKind.value = kind
  } catch {
    copiedKind.value = ''
    failedKind.value = kind
  }
  copyTimer = setTimeout(() => {
    copiedKind.value = ''
    failedKind.value = ''
  }, 2000)
}

watch([locale, activeView, selectedId, selectedSlideId], updateTitle, { immediate: true })

onMounted(() => {
  document.body.classList.add('showcase-page')
  const canonicalHash = activeView.value === 'blueprint'
    ? `#/blueprint/${selectedSlideId.value}`
    : `#/components/${selectedId.value}`
  window.history.replaceState(null, '', canonicalHash)
  window.addEventListener('hashchange', syncFromHash)
})

onUnmounted(() => {
  document.body.classList.remove('showcase-page')
  window.removeEventListener('hashchange', syncFromHash)
  if (copyTimer) clearTimeout(copyTimer)
})
</script>

<template>
  <div class="showcase-shell">
    <header class="showcase-header">
      <a class="showcase-brand" :href="`#/components/${componentCatalog[0].id}`" aria-label="SlideCraft">
        <span class="showcase-brand__mark" aria-hidden="true"><Layers :size="23" /></span>
        <span>
          <strong>SlideCraft</strong>
          <small>{{ t('showcase.title') }}</small>
        </span>
      </a>
      <p class="showcase-header__subtitle">{{ t('showcase.subtitle') }}</p>
      <div class="showcase-header__actions">
        <LanguagePicker />
        <a class="showcase-repository" :href="repositoryUrl" target="_blank" rel="noreferrer">
          <GitBranch :size="18" aria-hidden="true" />
          <span>{{ t('showcase.repository') }}</span>
          <ExternalLink :size="14" aria-hidden="true" />
        </a>
      </div>
    </header>

    <div class="showcase-layout">
      <aside class="showcase-sidebar">
        <div class="showcase-mode-switch" role="group" :aria-label="t('showcase.sectionSwitch')">
          <button
            type="button"
            class="showcase-mode-switch__button"
            :class="{ 'showcase-mode-switch__button--active': activeView === 'components' }"
            :aria-pressed="activeView === 'components'"
            @click="selectView('components')"
          >
            {{ t('showcase.componentsTab') }}
          </button>
          <button
            type="button"
            class="showcase-mode-switch__button"
            :class="{ 'showcase-mode-switch__button--active': activeView === 'blueprint' }"
            :aria-pressed="activeView === 'blueprint'"
            @click="selectView('blueprint')"
          >
            {{ t('showcase.blueprintTab') }}
          </button>
        </div>
        <template v-if="activeView === 'components'">
          <div class="showcase-search">
            <label class="sr-only" for="component-search">{{ t('showcase.search') }}</label>
            <Search :size="18" aria-hidden="true" />
            <input
              id="component-search"
              v-model="query"
              type="search"
              :placeholder="t('showcase.searchPlaceholder')"
              autocomplete="off"
            />
            <button v-if="query" type="button" :aria-label="t('showcase.clearSearch')" :title="t('showcase.clearSearch')" @click="query = ''">
              <X :size="16" aria-hidden="true" />
            </button>
          </div>
          <div class="showcase-sidebar__count">
            {{ t('showcase.componentCount', { count: filteredComponents.length }) }}
          </div>
          <nav class="showcase-nav" :aria-label="t('showcase.navigation')">
            <section v-for="category in componentCategories" :key="category" class="showcase-nav__group">
              <template v-if="componentsInCategory(category).length">
                <h2>{{ t(`showcase.categories.${category}`) }}</h2>
                <button
                  v-for="item in componentsInCategory(category)"
                  :key="item.id"
                  class="showcase-nav__item"
                  :class="{ 'showcase-nav__item--active': item.id === selected.id }"
                  type="button"
                  :aria-current="item.id === selected.id ? 'page' : undefined"
                  @click="selectComponent(item.id)"
                >
                  <span>{{ item.name }}</span>
                  <ChevronRight :size="15" aria-hidden="true" />
                </button>
              </template>
            </section>
            <p v-if="!filteredComponents.length" class="showcase-nav__empty">{{ t('showcase.noResults') }}</p>
          </nav>
        </template>
        <template v-else>
          <div class="showcase-sidebar__count">
            {{ t('showcase.blueprint.slideCount', { count: blueprintDeck.slides.length }) }}
          </div>
          <nav class="showcase-nav" :aria-label="t('showcase.blueprint.navigation')">
            <section class="showcase-nav__group">
              <h2>{{ t('showcase.blueprint.pageSkeletons') }}</h2>
              <button
                v-for="slide in blueprintDeck.slides"
                :key="slide.id"
                class="showcase-nav__item"
                :class="{ 'showcase-nav__item--active': slide.id === selectedBlueprintSlide.id }"
                type="button"
                :aria-current="slide.id === selectedBlueprintSlide.id ? 'page' : undefined"
                @click="selectBlueprintSlide(slide.id)"
              >
                <span>{{ blueprintSlideTitle(slide) }}</span>
                <ChevronRight :size="15" aria-hidden="true" />
              </button>
            </section>
          </nav>
        </template>
      </aside>

      <main v-if="activeView === 'components'" class="showcase-main">
        <section class="showcase-intro" aria-labelledby="component-title">
          <div>
            <span class="showcase-intro__category">{{ t(`showcase.categories.${selected.category}`) }}</span>
            <h1 id="component-title">{{ selected.name }}</h1>
            <p>{{ t(`showcase.components.${selected.id}`) }}</p>
          </div>
          <button class="showcase-link-button" type="button" :aria-label="t('showcase.copyLink')" @click="copyCurrentLink">
            <Check v-if="copiedKind === 'link'" :size="16" aria-hidden="true" />
            <Copy v-else :size="16" aria-hidden="true" />
            <span>{{ copiedKind === 'link' ? t('showcase.copied') : failedKind === 'link' ? t('showcase.copyFailed') : t('showcase.copyLink') }}</span>
          </button>
        </section>

        <section class="showcase-panel showcase-preview" aria-labelledby="preview-title">
          <header class="showcase-panel__header showcase-panel__header--inline">
            <div>
              <h2 id="preview-title">{{ t('showcase.preview') }}</h2>
              <p>{{ t('showcase.previewHint') }}</p>
            </div>
            <div v-if="selected.id === 'example-flow'" class="showcase-preview__options">
              <div
                class="showcase-preview__controls"
                role="group"
                :aria-label="t('showcase.previewVariant')"
              >
                <button
                  v-for="variant in exampleFlowVariants"
                  :key="variant"
                  class="showcase-preview__control"
                  :class="{ 'showcase-preview__control--active': exampleFlowVariant === variant }"
                  type="button"
                  :aria-pressed="exampleFlowVariant === variant"
                  @click="exampleFlowVariant = variant"
                >
                  {{ t(`showcase.exampleFlowVariants.${variant}`) }}
                </button>
              </div>
              <div
                class="showcase-preview__controls"
                role="group"
                :aria-label="t('showcase.previewDirection')"
              >
                <button
                  v-for="direction in exampleFlowDirections"
                  :key="direction"
                  class="showcase-preview__control"
                  :class="{ 'showcase-preview__control--active': exampleFlowDirection === direction }"
                  type="button"
                  :aria-pressed="exampleFlowDirection === direction"
                  @click="exampleFlowDirection = direction"
                >
                  {{ t(`showcase.exampleFlowDirections.${direction}`) }}
                </button>
              </div>
              <div v-if="exampleFlowVariant === 'unified'" class="showcase-preview__controls">
                <button
                  class="showcase-preview__control"
                  :class="{ 'showcase-preview__control--active': exampleFlowShowArrows }"
                  type="button"
                  :aria-pressed="exampleFlowShowArrows"
                  @click="exampleFlowShowArrows = !exampleFlowShowArrows"
                >
                  {{ t('showcase.exampleFlowArrowToggle') }}
                </button>
              </div>
              <div class="showcase-preview__controls">
                <button
                  class="showcase-preview__control"
                  :class="{ 'showcase-preview__control--active': exampleFlowShowInput }"
                  type="button"
                  :aria-pressed="exampleFlowShowInput"
                  @click="exampleFlowShowInput = !exampleFlowShowInput"
                >
                  {{ t('showcase.exampleFlowInputToggle') }}
                </button>
              </div>
            </div>
          </header>
          <div class="showcase-preview__stage">
            <SlideViewport>
              <ComponentExample
                :key="selected.id"
                :component-id="selected.id"
                :name="selected.name"
                :dark="selected.dark"
                :example-flow-variant="exampleFlowVariant"
                :example-flow-direction="exampleFlowDirection"
                :example-flow-show-input="exampleFlowShowInput"
                :example-flow-show-arrows="exampleFlowShowArrows"
              />
            </SlideViewport>
          </div>
        </section>

        <div class="showcase-details">
          <section class="showcase-panel showcase-usage" aria-labelledby="usage-title">
            <header class="showcase-panel__header showcase-panel__header--inline">
              <h2 id="usage-title">{{ t('showcase.usage') }}</h2>
              <button class="showcase-icon-button" type="button" :aria-label="t('showcase.copyCode')" :title="t('showcase.copyCode')" @click="copyText(usageCode, 'code')">
                <Check v-if="copiedKind === 'code'" :size="16" aria-hidden="true" />
                <Copy v-else :size="16" aria-hidden="true" />
                <span>{{ copiedKind === 'code' ? t('showcase.copied') : failedKind === 'code' ? t('showcase.copyFailed') : t('showcase.copyCode') }}</span>
              </button>
            </header>
            <pre class="showcase-code"><code>{{ usageCode }}</code></pre>
          </section>

          <section class="showcase-panel showcase-api" aria-labelledby="api-title">
            <header class="showcase-panel__header">
              <h2 id="api-title">API</h2>
            </header>
            <div class="showcase-api__section">
              <h3>{{ t('showcase.props') }}</h3>
              <ul v-if="selected.props.length" class="showcase-api__list">
                <li v-for="prop in selected.props" :key="prop"><code>{{ prop }}</code></li>
              </ul>
              <p v-else class="showcase-api__empty">{{ t('showcase.noProps') }}</p>
            </div>
            <div class="showcase-api__section">
              <h3>{{ t('showcase.slots') }}</h3>
              <ul v-if="selected.slots.length" class="showcase-slot-list">
                <li v-for="slot in selected.slots" :key="slot"><code>{{ slot }}</code></li>
              </ul>
              <p v-else class="showcase-api__empty">{{ t('showcase.noSlots') }}</p>
            </div>
            <a class="showcase-source-link" :href="sourceUrl" target="_blank" rel="noreferrer">
              <GitBranch :size="16" aria-hidden="true" />
              {{ t('showcase.viewSource') }}
              <ExternalLink :size="14" aria-hidden="true" />
            </a>
          </section>
        </div>

        <nav class="showcase-pagination" :aria-label="t('showcase.navigation')">
          <button type="button" @click="selectComponent(previousComponent.id)">
            <ChevronLeft :size="18" aria-hidden="true" />
            <span><small>{{ t('showcase.previous') }}</small><strong>{{ previousComponent.name }}</strong></span>
          </button>
          <button type="button" @click="selectComponent(nextComponent.id)">
            <span><small>{{ t('showcase.next') }}</small><strong>{{ nextComponent.name }}</strong></span>
            <ChevronRight :size="18" aria-hidden="true" />
          </button>
        </nav>
      </main>

      <main v-else class="showcase-main">
        <section class="showcase-intro" aria-labelledby="blueprint-title">
          <div>
            <span class="showcase-intro__category">{{ t('showcase.blueprint.eyebrow') }}</span>
            <h1 id="blueprint-title">{{ t('showcase.blueprint.title') }}</h1>
            <p>{{ selectedBlueprintNotes }}</p>
          </div>
          <button class="showcase-link-button" type="button" :aria-label="t('showcase.copyLink')" @click="copyCurrentLink">
            <Check v-if="copiedKind === 'link'" :size="16" aria-hidden="true" />
            <Copy v-else :size="16" aria-hidden="true" />
            <span>{{ copiedKind === 'link' ? t('showcase.copied') : failedKind === 'link' ? t('showcase.copyFailed') : t('showcase.copyLink') }}</span>
          </button>
        </section>

        <section class="showcase-panel showcase-preview" aria-labelledby="blueprint-preview-title">
          <header class="showcase-panel__header showcase-panel__header--inline">
            <div>
              <h2 id="blueprint-preview-title">{{ selectedBlueprintTitle }} · {{ t('showcase.preview') }}</h2>
              <p>{{ t('showcase.blueprint.previewHint') }}</p>
            </div>
            <div class="showcase-preview__options">
              <code class="showcase-theme-badge">theme: '{{ blueprintDeck.theme }}'</code>
              <span class="showcase-blueprint-counter">{{ blueprintSlideIndex + 1 }} / {{ blueprintDeck.slides.length }}</span>
            </div>
          </header>
          <div class="showcase-preview__stage">
            <SlideViewport theme="engineering-blueprint">
              <DeckSlide
                :key="selectedBlueprintSlide.id"
                :deck="blueprintDeck"
                :slide="selectedBlueprintSlide"
              />
            </SlideViewport>
          </div>
        </section>

        <div class="showcase-details">
          <section class="showcase-panel showcase-usage" aria-labelledby="blueprint-usage-title">
            <header class="showcase-panel__header showcase-panel__header--inline">
              <h2 id="blueprint-usage-title">{{ t('showcase.usage') }}</h2>
              <button class="showcase-icon-button" type="button" :aria-label="t('showcase.copyCode')" :title="t('showcase.copyCode')" @click="copyText(blueprintUsageCode, 'code')">
                <Check v-if="copiedKind === 'code'" :size="16" aria-hidden="true" />
                <Copy v-else :size="16" aria-hidden="true" />
                <span>{{ copiedKind === 'code' ? t('showcase.copied') : failedKind === 'code' ? t('showcase.copyFailed') : t('showcase.copyCode') }}</span>
              </button>
            </header>
            <pre class="showcase-code"><code>{{ blueprintUsageCode }}</code></pre>
          </section>

          <section class="showcase-panel showcase-api" aria-labelledby="blueprint-about-title">
            <header class="showcase-panel__header">
              <h2 id="blueprint-about-title">{{ t('showcase.blueprint.aboutTitle') }}</h2>
            </header>
            <div class="showcase-api__section">
              <h3>{{ t('showcase.blueprint.pointsTitle') }}</h3>
              <ul class="showcase-theme-points">
                <li>{{ t('showcase.blueprint.point1') }}</li>
                <li>{{ t('showcase.blueprint.point2') }}</li>
                <li>{{ t('showcase.blueprint.point3') }}</li>
              </ul>
            </div>
            <a class="showcase-source-link" :href="selectedBlueprintSourceUrl" target="_blank" rel="noreferrer">
              <GitBranch :size="16" aria-hidden="true" />
              {{ t('showcase.blueprint.viewSlideSource') }}
              <ExternalLink :size="14" aria-hidden="true" />
            </a>
            <a class="showcase-source-link" :href="blueprintRepositoryUrl" target="_blank" rel="noreferrer">
              <GitBranch :size="16" aria-hidden="true" />
              {{ t('showcase.blueprint.viewThemeSource') }}
              <ExternalLink :size="14" aria-hidden="true" />
            </a>
          </section>
        </div>

        <nav class="showcase-pagination" :aria-label="t('showcase.blueprint.navigation')">
          <button type="button" @click="selectBlueprintSlide(previousBlueprintSlide.id)">
            <ChevronLeft :size="18" aria-hidden="true" />
            <span><small>{{ t('showcase.blueprint.previous') }}</small><strong>{{ blueprintSlideTitle(previousBlueprintSlide) }}</strong></span>
          </button>
          <button type="button" @click="selectBlueprintSlide(nextBlueprintSlide.id)">
            <span><small>{{ t('showcase.blueprint.next') }}</small><strong>{{ blueprintSlideTitle(nextBlueprintSlide) }}</strong></span>
            <ChevronRight :size="18" aria-hidden="true" />
          </button>
        </nav>
      </main>
    </div>
  </div>
</template>

<style scoped>
.showcase-shell {
  min-height: 100dvh;
  background:
    radial-gradient(circle at 85% 0%, oklch(0.72 0.13 225 / 0.09), transparent 30rem),
    var(--surface-app);
}

.showcase-header {
  position: sticky;
  z-index: 40;
  top: 0;
  display: flex;
  min-height: 74px;
  align-items: center;
  gap: 32px;
  padding: 12px clamp(20px, 3vw, 48px);
  border-bottom: 1px solid var(--line);
  background: oklch(0.99 0.004 235 / 0.92);
  backdrop-filter: blur(16px);
}

.showcase-brand {
  display: flex;
  flex: none;
  align-items: center;
  gap: 11px;
  color: var(--ink);
  text-decoration: none;
}

.showcase-brand__mark {
  display: grid;
  width: 42px;
  height: 42px;
  place-items: center;
  border-radius: 12px;
  color: var(--on-dark);
  background: var(--surface-dark);
}

.showcase-brand > span:last-child {
  display: flex;
  flex-direction: column;
  line-height: 1.2;
}

.showcase-brand strong {
  font-size: 18px;
  letter-spacing: -0.02em;
}

.showcase-brand small {
  margin-top: 4px;
  color: var(--ink-muted);
  font-size: 11px;
}

.showcase-header__subtitle {
  flex: 1;
  color: var(--ink-muted);
  font-size: 13px;
}

.showcase-header__actions {
  display: flex;
  flex: none;
  align-items: center;
  gap: 10px;
}

.showcase-repository {
  display: flex;
  min-height: 44px;
  align-items: center;
  gap: 8px;
  padding: 8px 13px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  color: var(--ink-muted);
  background: var(--surface-slide);
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
}

.showcase-repository:hover {
  border-color: var(--line-strong);
  color: var(--accent);
}

.showcase-layout {
  display: grid;
  width: min(1680px, 100%);
  margin: 0 auto;
  grid-template-columns: 260px minmax(0, 1fr);
  gap: clamp(24px, 3vw, 48px);
  padding: 30px clamp(20px, 3vw, 48px) 56px;
}

.showcase-sidebar {
  position: sticky;
  top: 104px;
  align-self: start;
  max-height: calc(100dvh - 128px);
  overflow: auto;
  scrollbar-width: thin;
}

.showcase-search {
  display: flex;
  min-height: 44px;
  align-items: center;
  gap: 9px;
  padding: 0 11px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  color: var(--ink-muted);
  background: var(--surface-slide);
}

.showcase-search:focus-within {
  border-color: var(--accent);
  outline: 3px solid oklch(0.59 0.16 241 / 0.16);
}

.showcase-search input {
  width: 100%;
  min-width: 0;
  border: 0;
  outline: 0;
  color: var(--ink);
  background: transparent;
  font: inherit;
  font-size: 13px;
}

.showcase-search input::placeholder {
  color: var(--ink-muted);
  opacity: 0.8;
}

.showcase-search input::-webkit-search-cancel-button {
  display: none;
}

.showcase-search button {
  display: grid;
  flex: none;
  place-items: center;
}

.showcase-mode-switch {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--surface-muted);
}

.showcase-mode-switch__button {
  min-height: 34px;
  padding: 6px 8px;
  border-radius: var(--radius-control);
  color: var(--ink-muted);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.showcase-mode-switch__button:hover {
  color: var(--accent);
}

.showcase-mode-switch__button--active {
  color: var(--accent);
  background: var(--surface-slide);
  box-shadow: 0 1px 3px oklch(0.25 0.055 240 / 0.12);
}

.showcase-sidebar__count {
  margin: 16px 4px 22px;
  color: var(--ink-muted);
  font-family: var(--font-code);
  font-size: 11px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.showcase-nav {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.showcase-nav__group h2 {
  margin: 0 8px 8px;
  color: var(--ink-muted);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.showcase-nav__item {
  display: flex;
  width: 100%;
  min-width: 0;
  min-height: 38px;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 7px;
  color: var(--ink-muted);
  font-family: var(--font-code);
  font-size: 12px;
  text-align: left;
}

.showcase-nav__item span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.showcase-nav__item svg {
  opacity: 0;
}

.showcase-nav__item:hover {
  color: var(--ink);
  background: var(--surface-muted);
}

.showcase-nav__item:hover svg,
.showcase-nav__item--active svg {
  opacity: 1;
}

.showcase-nav__item--active {
  color: var(--accent);
  background: var(--surface-accent);
  font-weight: 700;
}

.showcase-nav__empty {
  padding: 20px 8px;
  color: var(--ink-muted);
  font-size: 13px;
}

.showcase-main {
  min-width: 0;
}

.showcase-intro {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
  margin-bottom: 24px;
}

.showcase-intro__category {
  color: var(--accent);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.showcase-intro h1 {
  margin-top: 4px;
  font-family: var(--font-code);
  font-size: clamp(28px, 3vw, 42px);
  letter-spacing: -0.045em;
  line-height: 1.2;
}

.showcase-intro p {
  max-width: 760px;
  margin-top: 10px;
  color: var(--ink-muted);
  font-size: 14px;
}

.showcase-link-button,
.showcase-icon-button {
  display: flex;
  flex: none;
  align-items: center;
  gap: 7px;
  border-radius: var(--radius-control);
  color: var(--ink-muted);
  font-size: 12px;
  font-weight: 600;
}

.showcase-link-button {
  min-height: 40px;
  padding: 8px 12px;
  border: 1px solid var(--line);
  background: var(--surface-slide);
}

.showcase-link-button:hover,
.showcase-icon-button:hover {
  color: var(--accent);
  background: var(--surface-accent);
}

.showcase-panel {
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--surface-slide);
  box-shadow: 0 8px 28px oklch(0.25 0.055 240 / 0.045);
}

.showcase-panel__header {
  padding: 18px 22px;
  border-bottom: 1px solid var(--line);
}

.showcase-panel__header h2 {
  font-size: 15px;
  line-height: 1.4;
}

.showcase-panel__header p {
  margin-top: 4px;
  color: var(--ink-muted);
  font-size: 12px;
}

.showcase-panel__header--inline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.showcase-preview .showcase-panel__header {
  flex-wrap: wrap;
}

.showcase-preview__options {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  margin-left: auto;
}

.showcase-preview__controls {
  display: flex;
  flex: none;
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--surface-muted);
}

.showcase-preview__control {
  min-height: 32px;
  padding: 6px 10px;
  border-radius: var(--radius-control);
  color: var(--ink-muted);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.showcase-preview__control:hover {
  color: var(--accent);
  background: var(--surface-accent);
}

.showcase-preview__control--active {
  color: var(--accent);
  background: var(--surface-accent);
  box-shadow: inset 0 0 0 1px var(--line-strong);
}

.showcase-preview__stage {
  height: min(62vh, 650px);
  min-height: 370px;
  padding: 20px;
  background: oklch(0.935 0.014 235 / 0.72);
}

.showcase-theme-badge {
  padding: 7px 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  color: var(--accent);
  background: var(--surface-accent);
  font-family: var(--font-code);
  font-size: 11px;
}

.showcase-blueprint-counter {
  display: flex;
  align-items: center;
  padding: 0 8px;
  color: var(--ink-muted);
  font-family: var(--font-code);
  font-size: 12px;
}

.showcase-theme-points {
  margin: 0;
  padding-left: 18px;
  color: var(--ink-muted);
  font-size: 12px;
  line-height: 1.8;
}

.showcase-details {
  display: grid;
  margin-top: 24px;
  grid-template-columns: minmax(0, 1.55fr) minmax(280px, 0.75fr);
  gap: 24px;
  align-items: start;
}

.showcase-icon-button {
  min-height: 34px;
  padding: 6px 9px;
}

.showcase-code {
  max-height: 450px;
  overflow: auto;
  padding: 22px;
  color: oklch(0.9 0.025 235);
  background: var(--surface-dark);
  font-size: 12px;
  line-height: 1.75;
  tab-size: 2;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.showcase-api__section {
  padding: 18px 20px;
  border-bottom: 1px solid var(--line);
}

.showcase-api__section h3 {
  margin-bottom: 12px;
  color: var(--ink-muted);
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.showcase-api__list {
  display: flex;
  flex-direction: column;
  gap: 9px;
  list-style: none;
}

.showcase-api__list code {
  display: block;
  color: var(--ink);
  font-size: 11px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.showcase-slot-list {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  list-style: none;
}

.showcase-slot-list code {
  padding: 3px 8px;
  border: 1px solid var(--line);
  border-radius: 5px;
  color: var(--accent);
  background: var(--surface-accent);
  font-size: 11px;
}

.showcase-api__empty {
  color: var(--ink-muted);
  font-size: 12px;
}

.showcase-source-link {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 17px 20px;
  color: var(--accent);
  font-size: 12px;
  font-weight: 700;
  text-decoration: none;
}

.showcase-source-link svg:last-child {
  margin-left: auto;
}

.showcase-source-link:hover {
  background: var(--surface-accent);
}

.showcase-pagination {
  display: grid;
  margin-top: 24px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.showcase-pagination button {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 12px;
  padding: 14px 18px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--surface-slide);
  text-align: left;
}

.showcase-pagination button:last-child {
  justify-content: flex-end;
  text-align: right;
}

.showcase-pagination button:hover {
  border-color: var(--line-strong);
  color: var(--accent);
}

.showcase-pagination span {
  display: flex;
  min-width: 0;
  flex-direction: column;
}

.showcase-pagination small {
  color: var(--ink-muted);
  font-size: 10px;
}

.showcase-pagination strong {
  overflow: hidden;
  font-family: var(--font-code);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

:global(body.showcase-page) {
  overflow: auto;
}

@media (max-width: 1100px) {
  .showcase-header__subtitle {
    display: none;
  }

  .showcase-header__actions {
    margin-left: auto;
  }

  .showcase-layout {
    grid-template-columns: 220px minmax(0, 1fr);
    gap: 24px;
  }

  .showcase-details {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 780px) {
  .showcase-header {
    gap: 12px;
    padding: 10px 16px;
  }

  .showcase-repository span,
  .showcase-repository svg:last-child {
    display: none;
  }

  .showcase-repository {
    padding: 8px 11px;
  }

  .showcase-layout {
    display: block;
    padding: 20px 16px 40px;
  }

  .showcase-sidebar {
    position: static;
    max-height: none;
    margin-bottom: 26px;
    overflow: visible;
  }

  .showcase-mode-switch {
    margin-bottom: 14px;
  }

  .showcase-sidebar__count {
    margin-bottom: 12px;
  }

  .showcase-nav {
    display: grid;
    max-height: 250px;
    padding-right: 4px;
    overflow: auto;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
  }

  .showcase-preview .showcase-panel__header {
    align-items: flex-start;
    flex-direction: column;
  }

  .showcase-preview__options {
    width: 100%;
    margin-left: 0;
  }

  .showcase-preview__controls {
    flex: 1;
  }

  .showcase-preview__control {
    flex: 1;
  }

  .showcase-preview__stage {
    height: 56.25vw;
    min-height: 260px;
    padding: 10px;
  }
}

@media (max-width: 520px) {
  .showcase-brand small {
    display: none;
  }

  .showcase-brand__mark {
    width: 38px;
    height: 38px;
  }

  .showcase-intro {
    align-items: flex-start;
  }

  .showcase-intro p {
    font-size: 13px;
  }

  .showcase-link-button {
    width: 40px;
    height: 40px;
    justify-content: center;
    padding: 8px;
  }

  .showcase-link-button span {
    display: none;
  }

  .showcase-link-button svg {
    color: var(--ink-muted);
  }

  .showcase-preview__stage {
    min-height: 220px;
  }

  .showcase-panel__header,
  .showcase-code {
    padding: 16px;
  }

  .showcase-panel__header p {
    display: none;
  }

  .showcase-icon-button span {
    display: none;
  }

  .showcase-pagination {
    gap: 10px;
  }

  .showcase-pagination button {
    padding: 12px;
  }
}
</style>

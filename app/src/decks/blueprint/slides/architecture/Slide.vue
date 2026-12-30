<script setup lang="ts">
import { computed } from 'vue'
import Slide from '../../../../core/Slide.vue'
import ArchitectureDiagram from '../../../../components/content/ArchitectureDiagram.vue'
import type { ArchitectureEdge, ArchitectureNode } from '../../../../components/content/ArchitectureDiagram.vue'
import Callout from '../../../../components/content/Callout.vue'
import { useSlideI18n } from '../../../../runtime/useSlideI18n'

interface NodeText {
  title: string
  description?: string
}

interface NoteItem {
  title: string
  body: string
}

const { t, tm } = useSlideI18n()

const nodeGeometry: Omit<ArchitectureNode, 'title' | 'description'>[] = [
  { id: 'client', x: 180, y: 180, width: 220, height: 108, kind: 'client', icon: 'browser' },
  { id: 'gateway', x: 560, y: 180, width: 240, height: 108, kind: 'service', icon: 'server' },
  { id: 'core', x: 980, y: 180, width: 260, height: 108, kind: 'service', icon: 'bot' },
  { id: 'external', x: 1400, y: 100, width: 240, height: 108, kind: 'external', icon: 'cloud' },
  { id: 'store', x: 1400, y: 270, width: 240, height: 100, kind: 'database', icon: 'database' },
]

const nodeTexts = computed(() => tm<NodeText[]>('nodeTexts'))
const nodes = computed<ArchitectureNode[]>(() => nodeGeometry.map((node, index) => ({
  ...node,
  title: nodeTexts.value[index]?.title ?? '',
  description: nodeTexts.value[index]?.description,
})))
const edges = computed<ArchitectureEdge[]>(() => [
  { from: 'client', to: 'gateway', route: 'orthogonal' },
  { from: 'gateway', to: 'core' },
  { from: 'core', to: 'external', route: 'orthogonal' },
  { from: 'core', to: 'store', route: 'orthogonal' },
])
const notes = computed(() => tm<NoteItem[]>('noteItems'))
</script>

<template>
  <Slide
    :eyebrow="t('eyebrow')"
    :title="t('title')"
    :duration="t('duration')"
    :footer="t('footer')"
    footer-right="Engineering Blueprint"
  >
    <ArchitectureDiagram
      :nodes="nodes"
      :edges="edges"
      :caption="t('caption')"
      :width="1600"
      :height="360"
    />
    <ol class="arch-notes">
      <li v-for="(note, index) in notes" :key="note.title">
        <span class="arch-notes__index">{{ String(index + 1).padStart(2, '0') }}</span>
        <strong>{{ note.title }}</strong>
        <span class="arch-notes__body">{{ note.body }}</span>
      </li>
    </ol>
    <Callout :title="t('conclusionLabel')">{{ t('conclusion') }}</Callout>
  </Slide>
</template>

<style scoped>
.arch-notes {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 24px;
  list-style: none;
}

.arch-notes li {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 12px;
  color: var(--ink);
  font-size: 22px;
  line-height: 1.45;
}

.arch-notes__index {
  color: var(--accent);
  font-family: var(--font-code);
  font-size: 18px;
  font-weight: 600;
}

.arch-notes strong {
  font-weight: 700;
}

.arch-notes__body {
  flex-basis: 100%;
  color: var(--ink-muted);
}
</style>

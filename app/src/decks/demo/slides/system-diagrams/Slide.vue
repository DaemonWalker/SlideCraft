<script setup lang="ts">
import { computed } from 'vue'
import Slide from '../../../../core/Slide.vue'
import { ArchitectureDiagram, SequenceDiagram, TwoColumn, Stack } from '../../../../components'
import type { ArchitectureEdge, ArchitectureNode } from '../../../../components/content/ArchitectureDiagram.vue'
import type { SequenceMessage, SequenceParticipant } from '../../../../components/content/SequenceDiagram.vue'
import { useSlideI18n } from '../../../../runtime/useSlideI18n'

const { t, tm } = useSlideI18n()
const nodeLayout: Record<string, Pick<ArchitectureNode, 'x' | 'y' | 'kind'>> = {
  client: { x: 140, y: 105, kind: 'client' },
  gateway: { x: 460, y: 105, kind: 'service' },
  orders: { x: 790, y: 105, kind: 'service' },
  queue: { x: 460, y: 340, kind: 'queue' },
  database: { x: 790, y: 340, kind: 'database' },
}
const architectureNodes = computed(() => tm<Omit<ArchitectureNode, 'x' | 'y'>[]>(
  'architecture.nodes',
).map((node) => ({ ...node, ...nodeLayout[node.id] })))
const architectureEdges = computed(() => tm<ArchitectureEdge[]>('architecture.edges'))
const participants = computed(() => tm<SequenceParticipant[]>('sequence.participants'))
const messages = computed(() => tm<SequenceMessage[]>('sequence.messages'))
</script>

<template>
  <Slide
    :eyebrow="t('eyebrow')"
    :title="t('title')"
    :subtitle="t('subtitle')"
    :footer="t('footer')"
    :duration="t('duration')"
    content-align="start"
  >
    <TwoColumn ratio="1fr 1fr" :gap="28" align="start">
      <template #left>
        <Stack :gap="18">
          <ArchitectureDiagram
            :nodes="architectureNodes"
            :edges="architectureEdges"
            :caption="t('architecture.caption')"
            :height="460"
          />
        </Stack>
      </template>
      <template #right>
        <SequenceDiagram
          :participants="participants"
          :messages="messages"
          :caption="t('sequence.caption')"
        />
      </template>
    </TwoColumn>
  </Slide>
</template>

<script setup lang="ts">
import { computed, useId, watch } from 'vue'
import { useI18n } from '../../i18n'
import type { SemanticTone } from '../types'
import { computeSequenceLayout } from './sequenceLayout.ts'

export interface SequenceParticipant {
  id: string
  title: string
  subtitle?: string
  tone?: SemanticTone
}

export interface SequenceMessage {
  from: string
  to: string
  label: string
  type?: 'sync' | 'async' | 'return'
}

const props = withDefaults(defineProps<{
  participants: SequenceParticipant[]
  messages: SequenceMessage[]
  caption?: string
  ariaLabel?: string
  width?: number
  messageGap?: number
  showNumbers?: boolean
}>(), {
  caption: '',
  ariaLabel: '',
  width: 1200,
  messageGap: 76,
  showNumbers: true,
})

const { t } = useI18n()

const markerId = useId()
const layout = computed(() => computeSequenceLayout({
  messages: props.messages,
  participantIds: new Set(props.participants.map((participant) => participant.id)),
  messageGap: props.messageGap,
}))
const height = computed(() => layout.value.height)
const participants = computed(() => {
  const count = Math.max(props.participants.length, 1)
  const boxWidth = Math.min(220, props.width / count - 36)
  return props.participants.map((participant, index) => ({
    ...participant,
    x: props.width * (index + 1) / (props.participants.length + 1),
    boxWidth,
    tone: participant.tone ?? 'default',
  }))
})
const participantMap = computed(() => new Map(participants.value.map((participant) => [participant.id, participant])))
const messages = computed(() => layout.value.items.flatMap((item) => {
  const { message } = item
  const from = participantMap.value.get(message.from)
  const to = participantMap.value.get(message.to)
  if (!from || !to) return []
  const y = item.y
  const self = item.self
  return [{
    ...message,
    index: item.index,
    fromX: from.x,
    toX: to.x,
    y,
    self,
    type: message.type ?? 'sync',
    path: self ? `M ${from.x} ${y} L ${from.x + 58} ${y} L ${from.x + 58} ${y + 34} L ${from.x} ${y + 34}` : `M ${from.x} ${y} L ${to.x} ${y}`,
    labelX: self ? from.x + 70 : (from.x + to.x) / 2,
    labelY: item.labelY,
    labelAnchor: self ? 'start' : 'middle',
    labelText: props.showNumbers ? `${item.index + 1}. ${message.label}` : message.label,
  }]
}))

watch(() => [layout.value.droppedCount, layout.value.effectiveGap, props.messageGap] as const, ([dropped, effectiveGap, rawGap]) => {
  if (!import.meta.env.DEV) return
  if (dropped > 0) {
    console.warn(`[SlideCraft] SequenceDiagram 有 ${dropped} 条消息的 from/to 未匹配参与者 id，已丢弃且不计入行高，请检查 from/to 是否匹配参与者 id。`)
  }
  if (rawGap < effectiveGap) {
    console.warn(`[SlideCraft] SequenceDiagram messageGap=${rawGap} 小于最小安全间距 ${effectiveGap}，已收敛为 ${effectiveGap}。`)
  }
}, { immediate: true })
</script>

<template>
  <figure
    class="sequence-diagram"
    :data-sequence-dropped-messages="layout.droppedCount > 0 ? String(layout.droppedCount) : undefined"
  >
    <figcaption v-if="caption">{{ caption }}</figcaption>
    <svg
      :viewBox="`0 0 ${width} ${height}`"
      role="img"
      :aria-label="ariaLabel || caption || t('app.sequenceDiagram.ariaLabel')"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <marker :id="markerId" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto" markerUnits="strokeWidth">
          <path d="M 0 0 L 10 5 L 0 10 z" class="sequence-diagram__arrow" />
        </marker>
        <marker :id="`${markerId}-return`" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto" markerUnits="strokeWidth">
          <path d="M 0 0 L 10 5 L 0 10 z" class="sequence-diagram__arrow sequence-diagram__arrow--return" />
        </marker>
      </defs>
      <g v-for="participant in participants" :key="participant.id">
        <line :x1="participant.x" :x2="participant.x" y1="86" :y2="height - 30" class="sequence-diagram__lifeline" />
        <rect
          :x="participant.x - participant.boxWidth / 2"
          :y="18"
          :width="participant.boxWidth"
          height="68"
          rx="14"
          class="sequence-diagram__participant"
          :class="`sequence-diagram__participant--${participant.tone}`"
        />
        <text :x="participant.x" :y="participant.subtitle ? 44 : 56" class="sequence-diagram__participant-title" text-anchor="middle">{{ participant.title }}</text>
        <text v-if="participant.subtitle" :x="participant.x" :y="68" class="sequence-diagram__participant-subtitle" text-anchor="middle">{{ participant.subtitle }}</text>
      </g>
      <g v-for="message in messages" :key="message.index">
        <path
          :d="message.path"
          class="sequence-diagram__message"
          :class="`sequence-diagram__message--${message.type}`"
          :marker-end="message.type === 'return' ? `url(#${markerId}-return)` : `url(#${markerId})`"
        />
        <text :x="message.labelX" :y="message.labelY" :text-anchor="message.labelAnchor" class="sequence-diagram__message-label">{{ message.labelText }}</text>
      </g>
    </svg>
  </figure>
</template>

<style scoped>
.sequence-diagram {
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--panel-border);
  border-radius: var(--radius-panel);
  background: var(--panel-bg);
}

.sequence-diagram figcaption {
  padding: 14px 22px;
  border-bottom: 1px solid var(--panel-border);
  color: var(--panel-ink);
  background: var(--panel-caption-bg);
  font-size: 18px;
  font-weight: 700;
}

.sequence-diagram svg {
  display: block;
  width: 100%;
  height: auto;
}

.sequence-diagram__lifeline {
  stroke: var(--line-strong);
  stroke-width: 2;
  stroke-dasharray: 6 6;
}

.sequence-diagram__participant {
  fill: var(--diagram-participant-fill);
  stroke: var(--diagram-participant-stroke);
  stroke-width: 2;
}

.sequence-diagram__participant--accent { fill: var(--diagram-participant-accent-fill); stroke: var(--diagram-participant-accent-stroke); }
.sequence-diagram__participant--success { fill: var(--diagram-participant-success-fill); stroke: var(--diagram-participant-success-stroke); }
.sequence-diagram__participant--warning { fill: var(--diagram-participant-warning-fill); stroke: var(--diagram-participant-warning-stroke); }

.sequence-diagram__participant-title {
  fill: var(--panel-ink);
  letter-spacing: 0;
  font-size: 22px;
  font-weight: 700;
}

.sequence-diagram__participant-subtitle {
  fill: var(--panel-muted-ink);
  letter-spacing: 0;
  font-family: var(--font-code);
  font-size: 14px;
}

.sequence-diagram__message {
  fill: none;
  stroke: var(--diagram-edge-stroke);
  stroke-width: 2.5;
}

.sequence-diagram__message--async { stroke-dasharray: 8 5; }
.sequence-diagram__message--return { stroke: var(--diagram-edge-return); stroke-dasharray: 7 5; }
.sequence-diagram__arrow { fill: var(--diagram-edge-stroke); }
.sequence-diagram__arrow--return { fill: var(--diagram-edge-return); }

.sequence-diagram__message-label {
  fill: var(--panel-ink);
  letter-spacing: 0;
  stroke: var(--diagram-label-halo);
  stroke-width: 6px;
  paint-order: stroke;
  font-size: 16px;
}
</style>

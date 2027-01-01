<script setup lang="ts">
import { computed, useId, watch } from 'vue'
import { useI18n } from '../../i18n'
import type { StepItem } from '../types'
import { boundaryPoint } from './svgGeometry.ts'

export interface CycleStep extends StepItem {}

interface NodePosition {
  x: number
  y: number
}

const props = withDefaults(defineProps<{
  items: CycleStep[]
  activeStep?: number
  centerLabel?: string
  caption?: string
  ariaLabel?: string
  width?: number
}>(), {
  activeStep: 0,
  centerLabel: '',
  caption: '',
  ariaLabel: '',
  width: 1400,
})

const { t } = useI18n()

const markerId = useId()
const isTruncated = computed(() => props.items.length > 5)
const isLinear = computed(() => props.items.length < 3)
const truncationLabel = computed(() => t('app.cycleDiagram.truncated', { total: props.items.length }))
const items = computed(() => props.items.slice(0, 5))
const height = computed(() => isLinear.value ? 320 : 590)
const hasActiveStep = computed(() => props.activeStep > 0)

const positions = computed<NodePosition[]>(() => {
  const count = items.value.length
  const centerX = props.width / 2

  if (isLinear.value) {
    return items.value.map((_, index) => ({
      x: props.width * (index + 1) / (count + 1),
      y: 160,
    }))
  }

  if (count === 3) {
    return [
      { x: centerX, y: 100 },
      { x: props.width * 0.75, y: 460 },
      { x: props.width * 0.25, y: 460 },
    ]
  }

  if (count === 4) {
    return [
      { x: props.width * 0.264, y: 110 },
      { x: props.width * 0.736, y: 110 },
      { x: props.width * 0.736, y: 450 },
      { x: props.width * 0.264, y: 450 },
    ]
  }

  return [
    { x: centerX, y: 90 },
    { x: props.width * 0.779, y: 250 },
    { x: props.width * 0.686, y: 475 },
    { x: props.width * 0.314, y: 475 },
    { x: props.width * 0.221, y: 250 },
  ]
})

const nodes = computed(() => items.value.map((item, index) => ({
  ...item,
  ...positions.value[index],
  index,
  width: 360,
  height: 150,
})))

const center = computed(() => ({
  x: positions.value.reduce((sum, position) => sum + position.x, 0) / positions.value.length,
  y: positions.value.reduce((sum, position) => sum + position.y, 0) / positions.value.length,
}))

const edges = computed(() => nodes.value.flatMap((node, index) => {
  if (isLinear.value && index === nodes.value.length - 1) return []
  const target = nodes.value[(index + 1) % nodes.value.length]
  const start = boundaryPoint(node, target)
  const end = boundaryPoint(target, node)
  return [{
    index,
    path: `M ${start.x} ${start.y} L ${end.x} ${end.y}`,
  }]
}))

watch(() => props.items.length, (count) => {
  if (!import.meta.env.DEV) return
  if (count < 3) {
    console.warn(`[SlideCraft] CycleDiagram 需要至少 3 个步骤，当前为 ${count} 个，已降级为横向布局。`)
  } else if (count > 5) {
    console.warn(`[SlideCraft] CycleDiagram 最多支持 5 个步骤，当前为 ${count} 个，仅显示前 5 个。`)
  }
}, { immediate: true })
</script>

<template>
  <div
    class="cycle-diagram"
    :data-cycle-truncated="isTruncated ? 'true' : undefined"
    :data-item-count="isTruncated ? String(props.items.length) : undefined"
    :data-cycle-degraded="isLinear ? 'linear' : undefined"
  >
    <figure class="cycle-diagram__figure">
      <figcaption v-if="caption">{{ caption }}</figcaption>
      <svg
        :viewBox="`0 0 ${width} ${height}`"
        role="img"
        :aria-label="ariaLabel || caption || t('app.cycleDiagram.ariaLabel')"
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <marker :id="markerId" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto" markerUnits="strokeWidth">
            <path d="M 0 0 L 10 5 L 0 10 z" class="cycle-diagram__arrow" />
          </marker>
        </defs>
        <g :class="{ 'cycle-diagram__edges--dimmed': hasActiveStep }">
          <path
            v-for="edge in edges"
            :key="edge.index"
            :d="edge.path"
            class="cycle-diagram__edge"
            :marker-end="`url(#${markerId})`"
          />
        </g>
        <g
          v-for="node in nodes"
          :key="`${node.title}-${node.index}`"
          class="cycle-diagram__node"
          :class="{
            'cycle-diagram__node--active': activeStep === node.index + 1,
            'cycle-diagram__node--dimmed': hasActiveStep && activeStep !== node.index + 1,
          }"
          :aria-current="activeStep === node.index + 1 ? 'step' : undefined"
        >
          <rect
            :x="node.x - node.width / 2"
            :y="node.y - node.height / 2"
            :width="node.width"
            :height="node.height"
            :rx="16"
            class="cycle-diagram__card"
          />
          <rect
            :x="node.x - node.width / 2 + 22"
            :y="node.y - node.height / 2 + 20"
            width="46"
            height="30"
            rx="15"
            class="cycle-diagram__badge"
          />
          <text
            :x="node.x - node.width / 2 + 45"
            :y="node.y - node.height / 2 + 41"
            text-anchor="middle"
            class="cycle-diagram__number"
          >{{ String(node.index + 1).padStart(2, '0') }}</text>
          <text
            :x="node.x - node.width / 2 + 24"
            :y="node.y - node.height / 2 + 84"
            class="cycle-diagram__title"
          >{{ node.title }}</text>
          <text
            v-if="node.description"
            :x="node.x - node.width / 2 + 24"
            :y="node.y - node.height / 2 + 120"
            class="cycle-diagram__description"
          >{{ node.description }}</text>
        </g>
        <foreignObject
          v-if="!isLinear && ($slots.center || centerLabel)"
          :x="center.x - 140"
          :y="center.y - 42"
          width="280"
          height="84"
        >
          <div class="cycle-diagram__center">
            <slot name="center">{{ centerLabel }}</slot>
          </div>
        </foreignObject>
      </svg>
      <div v-if="isTruncated" class="cycle-diagram__truncation" role="note">{{ truncationLabel }}</div>
    </figure>
    <div v-if="$slots.default" class="cycle-diagram__conclusion"><slot /></div>
  </div>
</template>

<style scoped>
.cycle-diagram {
  width: 100%;
  min-width: 0;
}

.cycle-diagram__figure {
  min-width: 0;
  border: 1px solid var(--panel-border);
  border-radius: var(--radius-panel);
  background: var(--panel-bg);
}

.cycle-diagram__figure figcaption {
  padding: 14px 22px;
  border-bottom: 1px solid var(--panel-border);
  color: var(--panel-ink);
  background: var(--panel-caption-bg);
  font-size: 18px;
  font-weight: 700;
}

.cycle-diagram__figure svg {
  width: 100%;
  height: auto;
}

.cycle-diagram__truncation {
  padding: 10px 22px;
  border-top: 1px solid var(--warning);
  color: var(--panel-ink);
  background: var(--surface-warning);
  font-size: 18px;
  font-weight: 700;
  line-height: 1.4;
  text-align: right;
}

.cycle-diagram__edge {
  fill: none;
  stroke: var(--diagram-cycle-accent);
  stroke-width: 2.5;
}

.cycle-diagram__edges--dimmed {
  opacity: 0.45;
}

.cycle-diagram__arrow {
  fill: var(--diagram-cycle-accent);
}

.cycle-diagram__card {
  fill: var(--diagram-cycle-card-fill);
  stroke: var(--diagram-cycle-card-stroke);
  stroke-width: 2;
}

.cycle-diagram__badge {
  fill: var(--diagram-cycle-accent);
}

.cycle-diagram__number {
  fill: var(--panel-on-accent);
  letter-spacing: 0;
  font-family: var(--font-code);
  font-size: 14px;
  font-weight: 700;
}

.cycle-diagram__title {
  fill: var(--panel-ink);
  letter-spacing: 0;
  font-size: 25px;
  font-weight: 700;
}

.cycle-diagram__description {
  fill: var(--panel-muted-ink);
  letter-spacing: 0;
  font-size: 16px;
}

.cycle-diagram__node--active .cycle-diagram__card {
  fill: var(--diagram-cycle-active-fill);
  stroke: var(--diagram-cycle-active-stroke);
  stroke-width: 3;
}

.cycle-diagram__node--dimmed {
  opacity: 0.45;
}

.cycle-diagram__center {
  display: grid;
  width: 100%;
  height: 100%;
  place-items: center;
  color: var(--diagram-cycle-accent);
  font-size: 26px;
  font-weight: 700;
  line-height: 1.35;
  text-align: center;
}

.cycle-diagram__conclusion {
  margin-top: 30px;
  padding: 22px 30px;
  border: 1px solid var(--panel-border);
  border-radius: var(--radius-panel);
  color: var(--panel-muted-ink);
  background: var(--panel-muted-bg);
  font-size: 22px;
}

.cycle-diagram__conclusion :deep(p + p) {
  margin-top: 6px;
}
</style>

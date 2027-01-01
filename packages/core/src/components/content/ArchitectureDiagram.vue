<script setup lang="ts">
import { AppWindow, Bot, Cloud, Database, Globe, Server, User } from '@lucide/vue'
import { computed, useId, watch } from 'vue'
import type { Component } from 'vue'
import { useI18n } from '../../i18n'
import { boundaryPoint } from './svgGeometry.ts'
import { wrapNodeText } from './architectureText.ts'

export type ArchitectureNodeKind = 'service' | 'client' | 'database' | 'cache' | 'queue' | 'external'

export type ArchitectureNodeIcon = 'user' | 'globe' | 'browser' | 'server' | 'bot' | 'database' | 'cloud'

export interface ArchitectureNode {
  id: string
  title: string
  description?: string
  x: number
  y: number
  width?: number
  height?: number
  kind?: ArchitectureNodeKind
  icon?: ArchitectureNodeIcon
}

export interface ArchitectureEdge {
  from: string
  to: string
  label?: string
  route?: 'direct' | 'orthogonal'
  tone?: 'default' | 'warning' | 'success'
}

const props = withDefaults(defineProps<{
  nodes: ArchitectureNode[]
  edges?: ArchitectureEdge[]
  caption?: string
  ariaLabel?: string
  width?: number
  height?: number
  wrap?: boolean
}>(), {
  edges: () => [],
  caption: '',
  ariaLabel: '',
  width: 1200,
  height: 560,
  wrap: true,
})

const { t } = useI18n()

const nodeIcons: Record<ArchitectureNodeIcon, Component> = {
  user: User,
  globe: Globe,
  browser: AppWindow,
  server: Server,
  bot: Bot,
  database: Database,
  cloud: Cloud,
}

const markerId = useId()
const TITLE_LINE_HEIGHT = 24
const DESC_LINE_HEIGHT = 20
const TITLE_TO_DESC_GAP = 28

const nodes = computed(() => props.nodes.map((node) => {
  const nodeWidth = node.width ?? 190
  const nodeHeight = node.height ?? (node.icon ? 112 : 86)
  const iconComponent = node.icon ? nodeIcons[node.icon] : undefined
  const maxTextWidth = Math.max(40, nodeWidth - 24)
  const titleWrap = wrapNodeText(node.title, 20, maxTextWidth, 2, props.wrap)
  const descriptionWrap = wrapNodeText(node.description ?? '', 14, maxTextWidth, 2, props.wrap)
  const titleLines = titleWrap.lines
  const descriptionLines = descriptionWrap.lines
  const titleCount = titleLines.length
  const descCount = descriptionLines.length
  const boxTop = node.y - nodeHeight / 2
  const boxBottom = node.y + nodeHeight / 2

  let titleStartY: number
  let descStartY: number
  if (titleCount <= 1 && descCount <= 1) {
    titleStartY = iconComponent ? node.y + (descCount ? 14 : 30) : node.y + (descCount ? -5 : 7)
    descStartY = iconComponent ? node.y + 44 : node.y + 24
  } else {
    const span = (titleCount - 1) * TITLE_LINE_HEIGHT + (descCount > 0 ? (titleCount > 0 ? TITLE_TO_DESC_GAP : 0) + (descCount - 1) * DESC_LINE_HEIGHT : 0)
    const regionTop = iconComponent ? boxTop + 52 : boxTop + 8
    const regionBottom = boxBottom - 8
    const regionHeight = regionBottom - regionTop
    titleStartY = regionTop + Math.max(0, (regionHeight - (span + 20)) / 2) + 15
    descStartY = titleStartY + (titleCount - 1) * TITLE_LINE_HEIGHT + (descCount > 0 ? (titleCount > 0 ? TITLE_TO_DESC_GAP : 0) : 0)
  }

  const lastBaseline = descCount > 0 ? descStartY + (descCount - 1) * DESC_LINE_HEIGHT : titleStartY + (titleCount - 1) * TITLE_LINE_HEIGHT
  const textBottom = lastBaseline + 4
  const textTop = titleStartY - 15
  const minTextTop = iconComponent ? boxTop + 46 : boxTop + 2
  const textBoundsExceeded = textBottom > boxBottom - 2 || textTop < minTextTop

  return {
    ...node,
    width: nodeWidth,
    height: nodeHeight,
    kind: node.kind ?? 'service',
    iconComponent,
    titleLines,
    descriptionLines,
    textTruncated: titleWrap.truncated || descriptionWrap.truncated,
    titleY: titleLines.map((_, index) => titleStartY + index * TITLE_LINE_HEIGHT),
    descriptionY: descriptionLines.map((_, index) => descStartY + index * DESC_LINE_HEIGHT),
    textBoundsExceeded,
  }
}))
const nodeMap = computed(() => new Map(nodes.value.map((node) => [node.id, node])))
const truncatedNodeIds = computed(() => nodes.value.filter((node) => node.textTruncated).map((node) => node.id))
const truncatedNodeIdAttr = computed(() => truncatedNodeIds.value.length ? truncatedNodeIds.value.join(',') : undefined)

const edges = computed(() => props.edges.flatMap((edge) => {
  const from = nodeMap.value.get(edge.from)
  const to = nodeMap.value.get(edge.to)
  if (!from || !to || from.id === to.id) return []
  const start = boundaryPoint(from, to)
  const end = boundaryPoint(to, from)
  const route = edge.route ?? 'direct'
  const middleX = (start.x + end.x) / 2
  const path = route === 'orthogonal'
    ? `M ${start.x} ${start.y} L ${middleX} ${start.y} L ${middleX} ${end.y} L ${end.x} ${end.y}`
    : `M ${start.x} ${start.y} L ${end.x} ${end.y}`
  return [{
    ...edge,
    path,
    labelX: middleX,
    labelY: (start.y + end.y) / 2 - 10,
    tone: edge.tone ?? 'default',
  }]
}))

watch(() => props.nodes.map((node) => node.icon), (icons) => {
  if (!import.meta.env.DEV) return
  icons.forEach((icon) => {
    if (icon && !(icon in nodeIcons)) {
      console.warn(`[SlideCraft] ArchitectureDiagram 不支持节点图标 "${icon}"，已按无图标节点渲染。`)
    }
  })
}, { immediate: true })

watch(() => nodes.value.filter((node) => node.textBoundsExceeded).map((node) => node.id), (ids) => {
  if (!import.meta.env.DEV || !ids.length) return
  console.warn(`[SlideCraft] ArchitectureDiagram 节点 ${ids.join('、')} 折行后的文字块高度大于当前节点可用文字区，建议调大 node.height 或 node.width（或缩短文案）。`)
}, { immediate: true })
</script>

<template>
  <figure class="architecture-diagram" :data-node-text-truncated="truncatedNodeIdAttr">
    <figcaption v-if="caption">{{ caption }}</figcaption>
    <svg
      :viewBox="`0 0 ${width} ${height}`"
      role="img"
      :aria-label="ariaLabel || caption || t('app.architectureDiagram.ariaLabel')"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <marker :id="markerId" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto" markerUnits="strokeWidth">
          <path d="M 0 0 L 10 5 L 0 10 z" class="architecture-diagram__arrow" />
        </marker>
        <marker :id="`${markerId}-warning`" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto" markerUnits="strokeWidth">
          <path d="M 0 0 L 10 5 L 0 10 z" class="architecture-diagram__arrow architecture-diagram__arrow--warning" />
        </marker>
        <marker :id="`${markerId}-success`" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto" markerUnits="strokeWidth">
          <path d="M 0 0 L 10 5 L 0 10 z" class="architecture-diagram__arrow architecture-diagram__arrow--success" />
        </marker>
      </defs>
      <g v-for="(edge, index) in edges" :key="`${edge.from}-${edge.to}-${index}`">
        <path
          :d="edge.path"
          class="architecture-diagram__edge"
          :class="`architecture-diagram__edge--${edge.tone}`"
          :marker-end="edge.tone === 'warning' ? `url(#${markerId}-warning)` : edge.tone === 'success' ? `url(#${markerId}-success)` : `url(#${markerId})`"
        />
        <text v-if="edge.label" :x="edge.labelX" :y="edge.labelY" class="architecture-diagram__edge-label" text-anchor="middle">{{ edge.label }}</text>
      </g>
      <g v-for="node in nodes" :key="node.id" class="architecture-diagram__node" :class="`architecture-diagram__node--${node.kind}`">
        <rect :x="node.x - node.width / 2" :y="node.y - node.height / 2" :width="node.width" :height="node.height" rx="16" />
        <component
          :is="node.iconComponent"
          v-if="node.iconComponent"
          :x="node.x - 15"
          :y="node.y - node.height / 2 + 14"
          :width="30"
          :height="30"
          :stroke-width="2"
          class="architecture-diagram__node-icon"
          aria-hidden="true"
        />
        <text
          v-if="node.titleLines.length"
          :x="node.x"
          :y="node.titleY[0]"
          class="architecture-diagram__node-title"
          text-anchor="middle"
        ><tspan
          v-for="(line, lineIndex) in node.titleLines"
          :key="lineIndex"
          :x="node.x"
          :y="node.titleY[lineIndex]"
        >{{ line }}</tspan></text>
        <text
          v-if="node.descriptionLines.length"
          :x="node.x"
          :y="node.descriptionY[0]"
          class="architecture-diagram__node-description"
          text-anchor="middle"
        ><tspan
          v-for="(line, lineIndex) in node.descriptionLines"
          :key="lineIndex"
          :x="node.x"
          :y="node.descriptionY[lineIndex]"
        >{{ line }}</tspan></text>
      </g>
    </svg>
  </figure>
</template>

<style scoped>
.architecture-diagram {
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--panel-border);
  border-radius: var(--radius-panel);
  background: var(--panel-bg);
}

.architecture-diagram figcaption {
  padding: 14px 22px;
  border-bottom: 1px solid var(--panel-border);
  color: var(--panel-ink);
  background: var(--panel-caption-bg);
  font-size: 18px;
  font-weight: 700;
}

.architecture-diagram svg {
  display: block;
  width: 100%;
  height: auto;
}

.architecture-diagram__edge {
  fill: none;
  stroke: var(--diagram-edge-stroke);
  stroke-width: 2.5;
}

.architecture-diagram__edge--warning { stroke: var(--diagram-edge-warning); }
.architecture-diagram__edge--success { stroke: var(--diagram-edge-success); }
.architecture-diagram__arrow { fill: var(--diagram-edge-stroke); }
.architecture-diagram__arrow--warning { fill: var(--diagram-edge-warning); }
.architecture-diagram__arrow--success { fill: var(--diagram-edge-success); }

.architecture-diagram__edge-label {
  fill: var(--panel-muted-ink);
  stroke: var(--diagram-label-halo);
  stroke-width: 7px;
  letter-spacing: 0;
  paint-order: stroke;
  font-family: var(--font-code);
  font-size: 15px;
}

.architecture-diagram__node > rect {
  fill: var(--diagram-node-fill);
  stroke: var(--diagram-node-stroke);
  stroke-width: 2;
}

.architecture-diagram__node--client > rect { fill: var(--diagram-node-client-fill); stroke: var(--diagram-node-client-stroke); }
.architecture-diagram__node--database > rect { fill: var(--diagram-node-database-fill); stroke: var(--diagram-node-database-stroke); }
.architecture-diagram__node--cache > rect { fill: var(--diagram-node-cache-fill); stroke: var(--diagram-node-cache-stroke); }
.architecture-diagram__node--queue > rect { fill: var(--diagram-node-queue-fill); stroke: var(--diagram-node-queue-stroke); }
.architecture-diagram__node--external > rect { fill: var(--diagram-node-external-fill); stroke: var(--diagram-node-external-stroke); stroke-dasharray: 7 5; }

.architecture-diagram svg.architecture-diagram__node-icon {
  width: 30px;
  height: 30px;
  fill: none;
  stroke-width: 2;
}

.architecture-diagram .architecture-diagram__node-icon {
  stroke: var(--diagram-node-stroke);
}

.architecture-diagram__node-icon :deep(*) {
  fill: none;
}

.architecture-diagram__node--client .architecture-diagram__node-icon { stroke: var(--diagram-node-client-stroke); }
.architecture-diagram__node--database .architecture-diagram__node-icon { stroke: var(--diagram-node-database-stroke); }
.architecture-diagram__node--cache .architecture-diagram__node-icon { stroke: var(--diagram-node-cache-stroke); }
.architecture-diagram__node--queue .architecture-diagram__node-icon { stroke: var(--diagram-node-queue-stroke); }
.architecture-diagram__node--external .architecture-diagram__node-icon { stroke: var(--diagram-node-external-stroke); }

.architecture-diagram__node-title {
  fill: var(--panel-ink);
  letter-spacing: 0;
  font-size: 20px;
  font-weight: 700;
}

.architecture-diagram__node-description {
  fill: var(--panel-muted-ink);
  letter-spacing: 0;
  font-size: 14px;
}
</style>

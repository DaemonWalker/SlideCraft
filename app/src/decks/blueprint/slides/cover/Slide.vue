<script setup lang="ts">
import { computed } from 'vue'
import Slide from '../../../../core/Slide.vue'
import TitleLayout from '../../../../components/layout/TitleLayout.vue'
import TagList from '../../../../components/content/TagList.vue'
import { useSlideI18n } from '../../../../runtime/useSlideI18n'

const { t, tm } = useSlideI18n()
const tags = computed(() => tm<string[]>('tags'))
</script>

<template>
  <Slide dark :footer="t('footer')" footer-right="Engineering Blueprint">
    <TitleLayout
      :eyebrow="t('eyebrow')"
      :title="t('heading')"
      :accent="t('accent')"
      :subtitle="t('subtitleText')"
      :meta="t('meta')"
    >
      <template #tags><TagList :items="tags" /></template>
      <template #visual>
        <svg class="cover-graph" viewBox="0 0 640 560" role="img" :aria-label="t('visualAlt')">
          <defs>
            <marker id="cover-arrow" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#60a5fa" />
            </marker>
            <marker id="cover-arrow-muted" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#94a3b8" />
            </marker>
          </defs>

          <!-- Solid primary flow: input -> core -> external tool, and core -> verification -->
          <path d="M 180 152 L 232 152" stroke="#60a5fa" stroke-width="2.5" fill="none" marker-end="url(#cover-arrow)" />
          <path d="M 405 152 L 457 152" stroke="#60a5fa" stroke-width="2.5" fill="none" marker-end="url(#cover-arrow)" />
          <path d="M 320 194 L 320 382" stroke="#60a5fa" stroke-width="2.5" fill="none" marker-end="url(#cover-arrow)" />
          <!-- Dashed return path: external tool data -> verification -->
          <path d="M 545 204 L 545 424 L 408 424" stroke="#94a3b8" stroke-width="2.5" fill="none" stroke-dasharray="8 6" marker-end="url(#cover-arrow-muted)" />

          <rect x="10" y="110" width="170" height="84" rx="16" fill="#122139" stroke="#29405f" stroke-width="2" />
          <text x="95" y="162" text-anchor="middle" fill="#f8fafc" font-size="22" font-weight="600" font-family="inherit">{{ t('nodeInput') }}</text>

          <rect x="235" y="110" width="170" height="84" rx="16" fill="#1d3a6e" stroke="#60a5fa" stroke-width="2" />
          <text x="320" y="162" text-anchor="middle" fill="#f8fafc" font-size="22" font-weight="600" font-family="inherit">{{ t('nodeCore') }}</text>

          <rect x="460" y="110" width="170" height="84" rx="16" fill="#0e2d33" stroke="#2dd4bf" stroke-width="2" />
          <text x="545" y="162" text-anchor="middle" fill="#f8fafc" font-size="22" font-weight="600" font-family="inherit">{{ t('nodeTool') }}</text>

          <rect x="235" y="382" width="170" height="84" rx="16" fill="#122139" stroke="#60a5fa" stroke-width="2" />
          <text x="320" y="434" text-anchor="middle" fill="#f8fafc" font-size="22" font-weight="600" font-family="inherit">{{ t('nodeVerify') }}</text>
        </svg>
      </template>
    </TitleLayout>
  </Slide>
</template>

<style scoped>
.cover-graph {
  width: 100%;
  height: auto;
}
</style>

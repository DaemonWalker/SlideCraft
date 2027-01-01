<script setup lang="ts">
import { Slide, useSlideI18n } from '@slidecraft/core'

const { t } = useSlideI18n()
</script>

<template>
  <Slide :title="t('title')" :duration="t('duration')" content-align="start">
    <svg viewBox="0 0 1400 620" style="width: 1400px; height: 620px;" role="img" aria-label="SVG overlap sample">
      <text class="overlap-a" x="80" y="120" font-size="42" font-weight="600" fill="#172033">第一段重叠标签 Alpha</text>
      <text class="overlap-b" x="112" y="132" font-size="42" font-weight="600" fill="#172033">第二段重叠标签 Beta</text>
      <text class="free-c" x="80" y="320" font-size="42" font-weight="600" fill="#172033">独立无重叠标签 Gamma</text>
      <g visibility="hidden">
        <text x="80" y="320" font-size="42" font-weight="600" fill="#172033">隐藏文字不应比较</text>
      </g>
      <g style="display: none">
        <text x="80" y="320" font-size="42" font-weight="600" fill="#172033">display none 文字不应比较</text>
      </g>
      <text class="free-d" x="80" y="480" font-size="42" font-weight="600" fill="#172033">底部另一个独立标签 Delta</text>
    </svg>
  </Slide>
</template>

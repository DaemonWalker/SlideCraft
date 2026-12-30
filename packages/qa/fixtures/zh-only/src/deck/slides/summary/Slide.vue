<script setup lang="ts">
import { Slide, useSlideI18n } from '@slidecraft/core'
import EdgeProbe from '../../components/EdgeProbe.vue'

const { t } = useSlideI18n()
</script>

<template>
  <Slide :eyebrow="t('section')" :title="t('title')" :subtitle="t('subtitle')">
    <p style="font-size: 36px;">{{ t('body') }}</p>
    <EdgeProbe />
  </Slide>
</template>

<script setup lang="ts">
import { Slide, StepReveal, useSlideI18n } from '@slidecraft/core'

const { t } = useSlideI18n()
const steps = [{ title: 'Next S1' }, { title: 'Next S2' }, { title: 'Next S3' }]
</script>

<template>
  <Slide :title="t('title')" :duration="t('duration')">
    <StepReveal :steps="steps" :keyboard="false" />
  </Slide>
</template>

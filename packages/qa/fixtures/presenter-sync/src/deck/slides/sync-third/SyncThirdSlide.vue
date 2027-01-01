<script setup lang="ts">
import { Slide, useSlideI18n } from '@slidecraft/core'
const { t } = useSlideI18n()
</script>

<template>
  <Slide :title="t('title')" :duration="t('duration')">
    <p class="third-marker" style="font-size: 32px;">Third slide body marker</p>
  </Slide>
</template>

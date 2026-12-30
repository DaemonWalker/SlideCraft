<script setup lang="ts">
import { computed } from 'vue'
import { BulletList, Slide, useSlideI18n } from '@slidecraft/core'

const { t, tm } = useSlideI18n()
const bullets = computed(() => tm<string[]>('bullets'))
const notes = computed(() => tm<string | undefined>('notes') ?? '')
</script>

<template>
  <Slide :eyebrow="t('section')" :title="t('title')" :subtitle="tm<string>('subtitle')">
    <BulletList :items="bullets" />
    <p style="margin-top: 24px; font-size: 24px;">{{ t('body') }}</p>
    <p class="en-note">{{ notes }}</p>
  </Slide>
</template>

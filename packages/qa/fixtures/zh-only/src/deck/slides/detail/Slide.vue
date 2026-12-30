<script setup lang="ts">
import { computed } from 'vue'
import { AttachmentDownload, Slide, useSlideI18n } from '@slidecraft/core'
import handoutUrl from '../../assets/handout.txt?attachment'
import EdgeProbe from '../../components/EdgeProbe.vue'

const { t, tm } = useSlideI18n()
const bullets = computed(() => tm<string[]>('bullets'))
</script>

<template>
  <Slide :eyebrow="t('section')" :title="t('title')" :duration="t('duration')">
    <ul style="font-size: 30px; line-height: 1.8;">
      <li v-for="item in bullets" :key="item">{{ item }}</li>
    </ul>
    <div style="margin-top: 36px; max-width: 1200px;">
      <AttachmentDownload :src="handoutUrl" file-name="fixture-handout.txt" :description="t('attachmentDesc')" />
    </div>
    <EdgeProbe />
  </Slide>
</template>

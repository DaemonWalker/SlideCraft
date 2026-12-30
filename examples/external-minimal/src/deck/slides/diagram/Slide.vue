<script setup lang="ts">
import { AttachmentDownload, ImageFigure, Slide, TwoColumn, useSlideI18n } from '@slidecraft/core'
import flowImage from '../../assets/flow.svg'
import notesFile from '../../assets/notes.txt?attachment'

const { t } = useSlideI18n()
</script>

<template>
  <Slide :title="t('title')" :subtitle="t('subtitle')" :eyebrow="t('eyebrow')" :footer="t('footer')">
    <TwoColumn ratio="1.3fr 0.7fr" align="center">
      <template #left>
        <ImageFigure :src="flowImage" :alt="t('imageAlt')" />
      </template>
      <template #right>
        <AttachmentDownload :src="notesFile" file-name="notes.txt" :description="t('attachmentDescription')" />
      </template>
    </TwoColumn>
  </Slide>
</template>

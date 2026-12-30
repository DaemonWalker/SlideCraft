<script setup lang="ts">
import { computed } from 'vue'
import Slide from '../../../../core/Slide.vue'
import Stack from '../../../../components/layout/Stack.vue'
import DataTable from '../../../../components/content/DataTable.vue'
import TagList from '../../../../components/content/TagList.vue'
import { useSlideI18n } from '../../../../runtime/useSlideI18n'

const { t, tm } = useSlideI18n()
const columns = computed(() => tm<string[]>('columns'))
const rows = computed(() => tm<string[][]>('rows'))
const tags = computed(() => tm<string[]>('tags'))
</script>

<template>
  <Slide
    :eyebrow="t('eyebrow')"
    :title="t('title')"
    :subtitle="t('subtitle')"
    :footer="t('footer')"
    :duration="t('duration')"
  >
    <Stack :gap="30">
      <DataTable :columns="columns" :rows="rows" />
      <TagList :items="tags" />
    </Stack>
  </Slide>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import Slide from '../../../../core/Slide.vue'
import Grid from '../../../../components/layout/Grid.vue'
import Callout from '../../../../components/content/Callout.vue'
import { useSlideI18n } from '../../../../runtime/useSlideI18n'

interface AgendaItem {
  title: string
  description: string
}

const { t, tm } = useSlideI18n()
const items = computed(() => tm<AgendaItem[]>('items'))
</script>

<template>
  <Slide
    :eyebrow="t('eyebrow')"
    :title="t('title')"
    :subtitle="t('subtitle')"
    :duration="t('duration')"
    :footer="t('footer')"
    footer-right="Engineering Blueprint"
  >
    <Grid :columns="2" :gap="24">
      <article v-for="(item, index) in items" :key="item.title" class="content-card agenda-card">
        <span class="bp-number">{{ String(index + 1).padStart(2, '0') }}</span>
        <h3 class="agenda-card__title">{{ item.title }}</h3>
        <p class="agenda-card__body">{{ item.description }}</p>
      </article>
    </Grid>
    <Callout :title="t('conclusionLabel')">{{ t('conclusion') }}</Callout>
  </Slide>
</template>

<style scoped>
.agenda-card__title {
  margin-top: 12px;
  color: var(--ink);
  font-size: 30px;
  font-weight: 700;
  line-height: 1.35;
}

.agenda-card__body {
  margin-top: 10px;
  color: var(--ink-muted);
  font-size: 22px;
  line-height: 1.5;
}
</style>

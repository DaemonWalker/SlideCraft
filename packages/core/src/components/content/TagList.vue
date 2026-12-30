<script setup lang="ts">
import { useI18n } from '../../i18n'

withDefaults(defineProps<{
  items?: string[]
  ariaLabel?: string
}>(), {
  items: () => [],
  ariaLabel: '',
})

const { t } = useI18n()
</script>

<template>
  <ul class="tag-list" :aria-label="ariaLabel || t('app.tagList.ariaLabel')">
    <li v-for="item in items" :key="item">{{ item }}</li>
  </ul>
</template>

<style scoped>
.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  list-style: none;
}

.tag-list li {
  padding: 7px 16px;
  border: 1px solid currentColor;
  border-radius: 999px;
  color: inherit;
  font-family: var(--font-code);
  font-size: 17px;
  line-height: 1.4;
  opacity: 0.82;
}
</style>

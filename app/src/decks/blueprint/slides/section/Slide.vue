<script setup lang="ts">
import { computed } from 'vue'
import Slide from '../../../../core/Slide.vue'
import SectionLayout from '../../../../components/layout/SectionLayout.vue'
import { useSlideI18n } from '../../../../runtime/useSlideI18n'

const { t, tm } = useSlideI18n()
const outline = computed(() => tm<string[]>('outline'))
</script>

<template>
  <Slide dark :footer="t('footer')" footer-right="Engineering Blueprint">
    <SectionLayout :number="1" :title="t('heading')" :description="t('description')">
      <ol class="section-outline">
        <li v-for="(item, index) in outline" :key="item">
          <span class="outline-index">{{ String(index + 1).padStart(2, '0') }}</span>
          <span>{{ item }}</span>
        </li>
      </ol>
    </SectionLayout>
  </Slide>
</template>

<style scoped>
.section-outline {
  display: flex;
  flex-wrap: wrap;
  gap: 16px 36px;
  margin-top: 36px;
  list-style: none;
  color: var(--on-dark);
  font-size: 22px;
}

.outline-index {
  margin-right: 10px;
  color: var(--accent-on-dark);
  font-family: var(--font-code);
  font-size: 18px;
  font-weight: 600;
}
</style>

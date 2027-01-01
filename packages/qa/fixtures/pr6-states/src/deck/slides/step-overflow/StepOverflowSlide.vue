<script setup lang="ts">
import { Slide, StepReveal, useSlideI18n } from '@slidecraft/core'

const { t } = useSlideI18n()
const steps = [
  { title: '步骤一：基线', description: '初始可见的简短内容' },
  { title: '步骤二：推进', description: '第二步推进的简短内容' },
  { title: '步骤三：完成态专属越界', description: '最后一步完成后触发复测' },
]
</script>

<template>
  <Slide :title="t('title')" :duration="t('duration')">
    <StepReveal :steps="steps">
      <template #default="{ step, index, active }">
        <div style="display: flex; gap: 20px; align-items: baseline;">
          <strong>{{ index + 1 }}. {{ step.title }}</strong>
          <p style="margin: 0;">{{ step.description }}</p>
          <p v-if="index === 2" class="step-overflow-escape" :style="{ position: 'fixed', left: active ? '2100px' : '0px', top: '300px', width: '300px', fontSize: '24px' }">完成态才可见的越界段落</p>
        </div>
      </template>
    </StepReveal>
  </Slide>
</template>

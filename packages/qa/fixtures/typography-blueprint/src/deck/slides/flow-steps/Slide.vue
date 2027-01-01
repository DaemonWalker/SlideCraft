<script setup lang="ts">
import { ExampleFlow, Slide, StepReveal, Timeline, useSlideI18n } from '@slidecraft/core'

const { t } = useSlideI18n()
</script>

<template>
  <Slide :title="t('title')" :eyebrow="t('section')" :duration="t('duration')" content-align="start">
    <div class="timeline-surface">
      <Timeline
        :items="[
          { meta: 'Q1 · 奠基', title: '统一契约', description: '收敛组件 props 与默认样式' },
          { meta: 'Q2 · 落地', title: '几何根修', description: '消除自调用叠字与折行重叠' },
          { meta: 'Q3 · 巡检', title: '全量回归', description: 'visual 与 offline 双重保障' },
        ]"
      />
    </div>
    <StepReveal
      :active-step="2"
      :show-controls="true"
      :steps="[
        { title: '先跑纯函数与静态检查', description: '字号、字重与 tone 契约前置收敛' },
        { title: '再看浏览器截图', description: '实看折行、行距与节点边界' },
      ]"
    />
    <ExampleFlow
      input-language="json"
      transform-language="ts"
      output-language="json"
      input-caption="原始输入"
      transform-caption="转换规则"
      output-caption="结构化输出"
      input-code="{ &quot;qty&quot;: 2 }"
      transform-code="return { total: qty * 10 }"
      output-code="{ &quot;total&quot;: 20 }"
    />
  </Slide>
</template>

<style scoped>
.timeline-surface {
  padding: 22px 28px 26px;
  border-radius: var(--radius-panel);
  color: var(--on-dark);
  background: var(--surface-dark);
}

.timeline-surface :deep(.timeline li) {
  border-top-color: var(--line-dark);
}

.step-reveal {
  margin-top: 18px;
}

.example-flow {
  margin-top: 18px;
}
</style>

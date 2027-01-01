<script setup lang="ts">
import { Callout, Card, Slide, StepReveal, TabPanel, useSlideI18n } from '@slidecraft/core'

const { t } = useSlideI18n()
const tabsA = [{ id: 'a1', label: '方案甲' }, { id: 'a2', label: '方案乙' }]
const tabsB = [{ id: 'b1', label: '指标一' }, { id: 'b2', label: '指标二' }]
const steps = [
  { title: '第一步：准备参数', description: '确认输入参数与上下文条件' },
  { title: '第二步：执行校验', description: '逐项核对输出结果' },
]
</script>

<template>
  <Slide :title="t('title')" :subtitle="t('subtitle')" :eyebrow="'PR6 HEALTHY'" :duration="t('duration')">
    <div class="healthy-grid">
      <TabPanel :items="tabsA" tabGroupKey="alpha" ariaLabel="第一组页签">
        <template #a1><Card title="方案甲详情">默认激活面板正文，字号充足且完全在画布内。</Card></template>
        <template #a2><Card title="方案乙详情">切换到方案乙后的非默认面板内容，截图应清晰显示本卡片标题。</Card></template>
      </TabPanel>
      <TabPanel :items="tabsB" ariaLabel="第二组页签">
        <template #b1><Card title="指标一详情">默认指标正文内容。</Card></template>
        <template #b2><Card title="指标二详情">第二组非默认指标面板正文内容。</Card></template>
      </TabPanel>
    </div>
    <div class="healthy-step">
      <StepReveal :steps="steps" />
    </div>
    <Callout title="结论">交互态开启时应产出方案乙、指标二以及 StepReveal 完成态截图。</Callout>
  </Slide>
</template>

<style scoped>
.healthy-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 32px;
}

.healthy-step {
  margin-top: 24px;
}
</style>

<script setup lang="ts">
import { CycleDiagram, Slide, TypewriterText, useSlideI18n } from '@slidecraft/core'

const { t } = useSlideI18n()
</script>

<template>
  <Slide :title="t('title')" :eyebrow="t('section')" :duration="t('duration')" content-align="start">
    <div class="cycle-wrap">
      <CycleDiagram
        caption="持续交付反馈环（5 步标准容量）"
        center-label="持续反馈"
        :active-step="0"
        :items="[
          { title: '需求澄清', description: '明确目标与验收口径' },
          { title: '方案设计', description: '拆解边界与接口契约' },
          { title: '实现验证', description: '编码并完成自动化测试' },
          { title: '评审发布', description: '复核变更并灰度上线' },
          { title: '度量复盘', description: '回收指标并沉淀经验' },
        ]"
      />
    </div>
    <TypewriterText :tokens="['把复杂系统讲清楚，', '让每一步都有据可查。']" :auto-play="false" :loop="false">
      <template #label>讲解主线 · TypewriterText</template>
      <p>下方补充说明保持 20px 以上正文字号，字重落在白名单内。</p>
    </TypewriterText>
  </Slide>
</template>

<style scoped>
.cycle-wrap {
  width: 1120px;
  margin: 0 auto 20px;
}
</style>

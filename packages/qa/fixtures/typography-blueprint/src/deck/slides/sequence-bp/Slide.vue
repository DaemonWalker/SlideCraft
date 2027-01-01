<script setup lang="ts">
import { SequenceDiagram, Slide, useSlideI18n } from '@slidecraft/core'

const { t } = useSlideI18n()
</script>

<template>
  <Slide :title="t('title')" :eyebrow="t('section')" :duration="t('duration')" content-align="start">
    <SequenceDiagram
      caption="消息间隙 44 自动收敛为 56（自调用槽位 72）"
      :width="1400"
      :message-gap="44"
      :participants="[
        { id: 'client', title: 'Web 客户端', subtitle: 'Browser SDK', tone: 'accent' },
        { id: 'api', title: '订单服务', subtitle: 'Order Service', tone: 'success' },
        { id: 'store', title: '库存中心', subtitle: 'Inventory', tone: 'warning' },
      ]"
      :messages="[
        { from: 'client', to: 'api', label: '提交订单 createOrder()' },
        { from: 'api', to: 'api', label: '本地校验参数并锁定幂等键' },
        { from: 'api', to: 'store', label: '预占库存 reserve()' },
        { from: 'store', to: 'api', type: 'return', label: '返回预占结果 200 OK' },
      ]"
    />
    <svg class="bp-legend" viewBox="0 0 1400 110" role="img" aria-label="蓝图自定义图例">
      <rect x="8" y="14" width="120" height="64" rx="10" class="bp-svg-box bp-svg-box--primary" />
      <text x="156" y="52" class="bp-svg-text">核心服务节点（bp-svg-text 22px）</text>
      <text x="760" y="52" class="bp-svg-subtext">同步调用实线 · 返回消息虚线（bp-svg-subtext 18px）</text>
    </svg>
  </Slide>
</template>

<style scoped>
.bp-legend {
  display: block;
  width: 100%;
  height: auto;
  margin-top: 22px;
}
</style>

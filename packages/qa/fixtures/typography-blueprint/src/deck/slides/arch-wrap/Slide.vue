<script setup lang="ts">
import { ArchitectureDiagram, Callout, Card, Slide, useSlideI18n } from '@slidecraft/core'

const { t } = useSlideI18n()
</script>

<template>
  <Slide :title="t('title')" :eyebrow="t('section')" :duration="t('duration')" content-align="start">
    <ArchitectureDiagram
      caption="默认 190 宽短标题不折行；长说明按节点宽度折行并协同 title 行距"
      :width="1400"
      :height="400"
      :nodes="[
        { id: 'web', title: 'Web 客户端', description: '浏览器接入层', x: 170, y: 120, kind: 'client', icon: 'browser' },
        { id: 'gw', title: 'API 网关', description: '鉴权与限流路由', x: 520, y: 120, icon: 'server', width: 210 },
        { id: 'svc', title: '订单履约与库存协同调度服务引擎', description: '负责订单状态机推进、幂等校验与跨仓库存协调', x: 890, y: 130, width: 230, height: 156, icon: 'bot' },
        { id: 'db', title: '订单库', description: '主从复制与归档', x: 1240, y: 120, kind: 'database', icon: 'database' },
        { id: 'plain', title: '异步审计日志汇聚节点说明', description: '消费领域事件并写入审计仓库供离线分析使用', x: 520, y: 310, width: 340, height: 112 },
      ]"
      :edges="[
        { from: 'web', to: 'gw', label: 'HTTPS' },
        { from: 'gw', to: 'svc', label: 'gRPC' },
        { from: 'svc', to: 'db', label: 'SQL' },
        { from: 'gw', to: 'plain', label: '事件流', route: 'orthogonal', tone: 'success' },
      ]"
    />
    <div class="card-row">
      <Card title="tone 契约" tone="accent">蓝色使用 accent，合法字重与字号开箱通过。</Card>
      <Callout title="保守高度策略" tone="success">wrap 默认开启但不自动改节点默认高度，超框时 DEV 提示调大 node.height。</Callout>
    </div>
  </Slide>
</template>

<style scoped>
.card-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 24px;
  margin-top: 22px;
}
</style>

<script setup lang="ts">
import { AttachmentDownload, ImageFigure, RequestResponse, Slide, useSlideI18n } from '@slidecraft/core'
import sampleUrl from '../../assets/sample.svg'

const { t } = useSlideI18n()
const pdfData = 'data:text/plain;base64,SGVsbG8gU2xpZGVjcmFmdA=='
</script>

<template>
  <Slide :title="t('title')" :eyebrow="t('section')" :duration="t('duration')" content-align="start">
    <RequestResponse
      caption="POST /api/orders · 创建订单"
      :request="{ method: 'POST', path: '/api/orders', headers: { 'Content-Type': 'application/json' }, body: '{ &quot;sku&quot;: &quot;A1&quot; }' }"
      :response="{ status: 201, statusText: 'Created', duration: '42ms', headers: { 'X-Trace': 'req-01' }, body: '{ &quot;ok&quot;: true }' }"
    />
    <div class="asset-row">
      <AttachmentDownload :src="pdfData" file-name="order-notes.txt" description="离线交付附带的字段说明与接口约束清单" />
      <ImageFigure :src="sampleUrl" alt="服务拓扑示意" caption="图 1 · 网关到存储的三段式拓扑（点击可放大）" :zoomable="false" />
    </div>
  </Slide>
</template>

<style scoped>
.asset-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 24px;
  align-items: start;
  margin-top: 20px;
}
</style>

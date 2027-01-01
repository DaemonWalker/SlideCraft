<script setup lang="ts">
import { Slide, TabPanel, useSlideI18n } from '@slidecraft/core'

const { t } = useSlideI18n()
const tabs = [{ id: 'first', label: '默认页签' }, { id: 'overflowing', label: '溢出页签' }]
</script>

<template>
  <Slide :title="t('title')" :duration="t('duration')">
    <TabPanel :items="tabs" tabGroupKey="overflow-demo">
      <template #first>
        <p class="tab-default-body">默认页签正文完全在画布内，初始态检查应当通过。</p>
      </template>
      <template #overflowing>
        <p class="tab-overflow-visible" style="font-size: 32px;">溢出页签已激活：非默认状态截图证据文本</p>
        <p class="tab-overflow-escape" style="position: fixed; left: 2240px; top: 220px; width: 300px; font-size: 24px;">页签隐藏态不可见的越界内容</p>
      </template>
    </TabPanel>
  </Slide>
</template>

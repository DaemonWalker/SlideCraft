<script setup lang="ts">
import { Slide, useSlideI18n } from '@slidecraft/core'
import diagramUrl from '../../assets/diagram.svg'

const { t } = useSlideI18n()
</script>

<template>
  <Slide :title="t('title')" :duration="t('duration')" content-align="start">
    <div class="sample-clips" style="display: flex; flex-direction: column; gap: 20px; margin-top: 24px;">
      <div class="clip-v" style="width: 760px; height: 76px; overflow-y: hidden; overflow-x: hidden; font-size: 28px; line-height: 38px;">
        这段正文包含多行中文内容用于制造明显的垂直裁切：第一行可见、第二行部分可见、后续第三行与第四行完全被裁掉看不见。
      </div>
      <div class="clip-h" style="width: 280px; height: 48px; white-space: nowrap; overflow-x: hidden; font-size: 28px; line-height: 40px;">
        水平方向严重超宽文本内容不会被换行只会横向被隐藏裁掉
      </div>
      <div class="decor-clip" style="width: 120px; height: 120px; overflow: hidden; border-radius: 20px;">
        <img :src="diagramUrl" alt="" style="width: 320px; max-width: none; height: auto;" />
      </div>
      <div class="allowed-clip" data-qa-allow-overflow style="width: 500px; height: 40px; overflow: hidden; font-size: 24px; line-height: 34px;">
        已声明 data-qa-allow-overflow 的容器允许故意裁切不应报告
      </div>
      <div class="ignored-clip" data-qa-ignore style="width: 500px; height: 40px; overflow: hidden; font-size: 24px; line-height: 34px;">
        位于 data-qa-ignore 内的容器不应报告裁切问题
      </div>
    </div>
  </Slide>
</template>

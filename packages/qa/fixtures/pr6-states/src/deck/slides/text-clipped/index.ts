import { defineSlide } from '@slidecraft/core'
import TextClippedSlide from './TextClippedSlide.vue'

export default defineSlide({
  id: 'pr6-text-clipped',
  component: TextClippedSlide,
  content: {
    'zh-CN': {
      title: '容器内文本裁切负样本与豁免项',
      section: 'W7 规则样本',
      duration: '2 分钟',
      notes: '负样本包含垂直与水平裁切以及装饰/豁免反例。',
    },
  },
})

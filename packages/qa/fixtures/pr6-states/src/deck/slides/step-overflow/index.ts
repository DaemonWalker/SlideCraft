import { defineSlide } from '@slidecraft/core'
import StepOverflowSlide from './StepOverflowSlide.vue'

export default defineSlide({
  id: 'pr6-step-overflow',
  component: StepOverflowSlide,
  content: {
    'zh-CN': {
      title: '逐步显现完成态负样本',
      section: '交互态负样本',
      duration: '2 分钟',
      notes: '最后一步展开后出现越界元素。',
    },
  },
})

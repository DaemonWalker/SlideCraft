import { defineSlide } from '@slidecraft/core'
import TabOverflowSlide from './TabOverflowSlide.vue'

export default defineSlide({
  id: 'pr6-tab-overflow',
  component: TabOverflowSlide,
  content: {
    'zh-CN': {
      title: '非默认页签溢出负样本',
      section: '交互态负样本',
      duration: '2 分钟',
      notes: '第二个 tab 激活时出现越界段落。',
    },
  },
})

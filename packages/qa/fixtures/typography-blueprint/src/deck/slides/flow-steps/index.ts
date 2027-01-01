import { defineSlide } from '@slidecraft/core'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'flow-steps',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '时间线与步骤流',
      section: '组件字阶',
      duration: '5 分钟',
      subtitle: 'Timeline / StepReveal / ExampleFlow',
      notes: '全组件蓝图 typography 验证页。',
    },
  },
})

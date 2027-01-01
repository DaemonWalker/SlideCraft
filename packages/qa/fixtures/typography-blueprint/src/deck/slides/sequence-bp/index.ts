import { defineSlide } from '@slidecraft/core'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'sequence-bp',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '时序图与蓝图子标签',
      section: '组件字阶',
      duration: '5 分钟',
      subtitle: 'SequenceDiagram self-call gap=44 收敛',
      notes: '全组件蓝图 typography 验证页。',
    },
  },
})

import { defineSlide } from '@slidecraft/core'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'arch-wrap',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '架构图折行与卡片',
      section: '组件字阶',
      duration: '5 分钟',
      subtitle: 'ArchitectureDiagram wrap / Card / Callout',
      notes: '全组件蓝图 typography 验证页。',
    },
  },
})

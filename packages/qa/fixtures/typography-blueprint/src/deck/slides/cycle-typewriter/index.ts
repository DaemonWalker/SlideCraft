import { defineSlide } from '@slidecraft/core'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'cycle-typewriter',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '循环图与打字文本',
      section: '组件字阶',
      duration: '5 分钟',
      subtitle: 'CycleDiagram 5 项 / TypewriterText',
      notes: '全组件蓝图 typography 验证页。',
    },
  },
})

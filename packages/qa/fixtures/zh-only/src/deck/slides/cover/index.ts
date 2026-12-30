import { defineSlide } from '@slidecraft/core'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'cover',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '封面：中文主标题',
      section: '开场',
      duration: '3 分钟',
      subtitle: '固定英文文案测试页',
      notes: '这是封面讲师备注。',
    },
  },
})

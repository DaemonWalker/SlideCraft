import { defineSlide } from '@slidecraft/core'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'flow-en',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '双栏回退与固定术语',
      section: '布局',
      leftTitle: '左侧标题',
      leftBody: '英文未提供 leftBody，回退中文。',
    },
    en: {
      title: 'Two-column Fallback Layout',
      section: 'Layout',
      leftTitle: 'Left English Title',
    },
  },
})

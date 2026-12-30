import { defineSlide } from '@slidecraft/core'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'summary',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '总结与回顾',
      section: '收尾',
      subtitle: 'Summary in English (fixed)',
      body: '中文总结正文，验证第三页渲染与末页边界。',
      notes: '总结备注。',
    },
  },
})

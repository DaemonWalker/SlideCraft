import { defineSlide } from '@slidecraft/core'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'request-assets',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '接口与附件字阶',
      section: '组件字阶',
      duration: '5 分钟',
      subtitle: 'RequestResponse / Attachment / ImageFigure',
      notes: '全组件蓝图 typography 验证页。',
    },
  },
})

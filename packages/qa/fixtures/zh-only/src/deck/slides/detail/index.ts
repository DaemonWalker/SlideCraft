import { defineSlide } from '@slidecraft/core'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'detail',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '内容要点与附件',
      section: '核心内容',
      duration: '5 分钟',
      notes: '介绍要点并提供离线附件。',
      bullets: ['第一条中文要点', '第二条中文要点', 'Fixed English bullet 3'],
      attachmentDesc: '本地纯文本练习附件',
    },
  },
})

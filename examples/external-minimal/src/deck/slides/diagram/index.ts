import { defineSlide } from '@slidecraft/core'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'diagram',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '本地 SVG 与附件内嵌',
      section: '离线资源',
      subtitle: '静态导入构建资源并由 singlefile 内嵌',
      eyebrow: 'OFFLINE ASSETS',
      footer: '外部最小课件',
      imageAlt: '输入到构建到离线 HTML 的流程示意',
      attachmentDescription: '本地说明附件，点击后离线解码下载。',
    },
  },
})

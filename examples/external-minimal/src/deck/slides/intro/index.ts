import { defineSlide } from '@slidecraft/core'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'intro',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '独立外部课件已就绪',
      section: '开场',
      subtitle: '通过 file: 安装 @slidecraft/core 源码包',
      eyebrow: 'EXTERNAL MINIMAL',
      footer: '外部最小课件',
      bullets: [
        '只从 @slidecraft/core 公共入口导入组件与构造函数',
        'Vue SFC 与 content 按页面聚合',
        '离线单文件无需服务器即可打开',
      ],
    },
  },
})

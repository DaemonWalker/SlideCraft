import { defineSlide } from '@slidecraft/core'
import SlideComponent from './CoverSlide.vue'

export default defineSlide({
  id: 'template-cover',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '组件化工程实践',
      section: '开场',
      eyebrow: 'ENGINEERING PRACTICE',
      accent: '从组件到交付',
      subtitle: '可复制的公共页面模板示例',
      meta: '研发培训 · 45 分钟',
      footer: 'SlideCraft 公共模板',
      tags: ['Vue 3', 'TypeScript', '离线交付'],
    },
    en: {
      title: 'Component Engineering Practice',
      section: 'Opening',
      accent: 'From components to delivery',
      tags: ['Vue 3', 'TypeScript', 'Offline delivery'],
    },
  },
})

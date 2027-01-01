import { defineSlide } from '@slidecraft/core'
import SlideComponent from './TwoColumnSlide.vue'

export default defineSlide({
  id: 'template-two-column',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '传统方式与组件化方式',
      section: '方案对比',
      eyebrow: '02 · 方案对比',
      subtitle: '两栏结构适合对照方案、职责或步骤',
      leftCards: [
        { title: '手工排版', body: '每页重复调整字号、颜色和卡片间距。' },
        { title: '分散文案', body: '页面文案散落在模板与多份大字典中。' },
      ],
      rightCards: [
        { title: '公共组件组合', body: '复用布局与内容组件，保持统一字阶。' },
        { title: '按页聚合内容', body: '<PageName>Slide.vue 与同目录 index.ts 就近维护。' },
      ],
      footer: 'SlideCraft 公共模板',
    },
    en: {
      title: 'Ad-hoc Layout vs. Components',
      section: 'Comparison',
      leftCards: [
        { title: 'Manual layout', body: 'Repeated font, color, and spacing tweaks per slide.' },
      ],
      rightCards: [
        { title: 'Shared components', body: 'Consistent typography via reusable blocks.' },
      ],
    },
  },
})

import { defineSlide } from '@slidecraft/core'
import SlideComponent from './CustomSlide.vue'

export default defineSlide({
  id: 'template-custom',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '自定义 HTML 与局部样式',
      section: '自由创作',
      eyebrow: '06 · 自由创作',
      subtitle: '标准组件不满足设计时可直接编写局部结构',
      metrics: [
        { value: '1920', label: '逻辑画布宽度' },
        { value: '1080', label: '逻辑画布高度' },
        { value: '0', label: '外部网络依赖' },
      ],
      calloutLabel: '原则',
      callout: '自定义页面仍复用主题 CSS 变量，并保持固定画布尺寸。',
      footer: 'SlideCraft 公共模板',
    },
  },
})

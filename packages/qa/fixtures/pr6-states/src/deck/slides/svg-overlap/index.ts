import { defineSlide } from '@slidecraft/core'
import SvgOverlapSlide from './SvgOverlapSlide.vue'

export default defineSlide({
  id: 'pr6-svg-overlap',
  component: SvgOverlapSlide,
  content: {
    'zh-CN': {
      title: 'SVG 文本互撞负样本与可见性排除',
      section: 'W7 规则样本',
      duration: '2 分钟',
      notes: '两段 SVG text 明显重叠；隐藏文本不参与比较。',
    },
  },
})

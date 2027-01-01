import { defineSlide } from '@slidecraft/core'
import HealthySlide from './HealthySlide.vue'

export default defineSlide({
  id: 'pr6-healthy',
  component: HealthySlide,
  content: {
    'zh-CN': {
      title: '交互态巡检健康页：双页签组件与逐步显现组合验证长标题折行效果',
      section: '健康基线',
      duration: '2 分钟',
      subtitle: '这是一段用于检查正文 text-wrap pretty 与多组件布局配合的中等长度中文副标题文本',
      notes: '健康页：两个 TabPanel 与 StepReveal 完成态均在画布内。',
    },
  },
})

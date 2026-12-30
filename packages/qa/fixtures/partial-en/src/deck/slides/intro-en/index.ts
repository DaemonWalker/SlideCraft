import { defineSlide } from '@slidecraft/core'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'intro-en',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '英文缺字段回退测试',
      section: '多语言',
      subtitle: '英文只翻译部分字段',
      bullets: ['中文要点甲（英文缺省时应回退）', '中文要点乙'],
      body: '中文正文在英文模式下应回退显示。',
      notes: '中文讲师备注（英文可省略）。',
    },
    en: {
      title: 'English Partial Title',
      section: 'Internationalization',
    },
  },
})

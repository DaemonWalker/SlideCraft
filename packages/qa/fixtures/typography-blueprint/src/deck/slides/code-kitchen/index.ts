import { defineSlide } from '@slidecraft/core'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'code-kitchen',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '代码与配置字阶',
      section: '组件字阶',
      duration: '5 分钟',
      subtitle: 'CodeDiff / CodeBlock / Terminal / Config',
      notes: '全组件蓝图 typography 验证页。',
    },
  },
})

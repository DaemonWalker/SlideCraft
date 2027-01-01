import { defineSlide } from '@slidecraft/core'
import SlideComponent from './CodeExplainSlide.vue'

export default defineSlide({
  id: 'template-code-explain',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '页面入口与内容定义',
      section: '代码讲解',
      duration: '6 分钟',
      eyebrow: '03 · 代码讲解',
      subtitle: '左侧代码，右侧讲解要点',
      language: 'ts',
      codeCaption: 'src/deck/slides/example/index.ts',
      code: `import { defineSlide } from '@slidecraft/core'\nimport SlideComponent from './ExampleSlide.vue'\n\nexport default defineSlide({\n  id: 'example',\n  component: SlideComponent,\n  content: { 'zh-CN': { title: '示例', section: '核心' } },\n})`,
      points: [
        'defineSlide 保留 content 的字面类型推导',
        '基础语言必须提供 title 与 section 字符串',
        '页面组件通过 useSlideI18n 读取相对路径字段',
      ],
      calloutLabel: '提示',
      callout: '数组与对象字段使用 computed(() => tm<T>(field)) 保持响应式。',
      footer: 'SlideCraft 公共模板',
    },
  },
})

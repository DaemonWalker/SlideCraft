import { defineSlide } from '@slidecraft/core'
import SlideComponent from './BulletSlide.vue'

export default defineSlide({
  id: 'template-bullets',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '页面维护的三条原则',
      section: '基础原则',
      duration: '5 分钟',
      eyebrow: '01 · 基础原则',
      subtitle: '结构、内容与样式各自归位',
      bullets: [
        '页面结构使用普通 Vue SFC，不引入 JSON 页面描述',
        '多语言正文与元数据统一写入同页 index.ts 的 content',
        '框架组件、主题样式和取词能力只从 @slidecraft/core 导入',
      ],
      calloutLabel: '结论',
      callout: '页面元数据只维护一份，导航、备注与浏览器标题自动同步。',
      footer: 'SlideCraft 公共模板',
    },
    en: {
      title: 'Three Principles of Page Authoring',
      section: 'Principles',
      bullets: [
        'Compose pages with ordinary Vue SFCs instead of a JSON page DSL',
        'Keep localized copy and metadata in the sibling index.ts content',
        'Import components and composables only from @slidecraft/core',
      ],
      callout: 'One source of truth for page metadata keeps navigation and notes in sync.',
    },
  },
})

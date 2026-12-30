import { defineSlide } from '../../../../core/define'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'library',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '常用表达，都有对应组件',
      section: '组件体系',
      duration: '组件目录',
      notes: '组件分为布局、文本、媒体、图形和信息几类。新增组件时应复用全局主题变量，不要在页面中重复定义颜色和字号体系。',
      eyebrow: '03 · 组件库',
      subtitle: '默认样式来自同一组主题变量，避免每一页各自为战。',
      footer: '可复用组件',
      columns: [
        '组件',
        '类别',
        '典型用途',
      ],
      rows: [
        [
          'TwoColumn / Grid',
          '布局',
          '双栏对比、多栏卡片、内容分组',
        ],
        [
          'BulletList / TagList',
          '文本',
          '要点拆解、技术标签、特性概览',
        ],
        [
          'CodeBlock / ImageFigure',
          '媒体',
          '代码讲解、流程截图、图文说明',
        ],
        [
          'FlowDiagram / Timeline',
          '图形',
          '步骤流程、实施路径、阶段规划',
        ],
        [
          'DataTable / Callout',
          '信息',
          '参数对照、结论强调、风险提示',
        ],
      ],
      tags: [
        '统一主题',
        'TypeScript 类型',
        'Vue Slots 扩展',
        '固定画布适配',
      ],
    },
    ja: {
      title: 'よく使う表現に対応するコンポーネント',
      section: 'コンポーネント体系',
      duration: 'コンポーネント一覧',
      notes: 'コンポーネントはレイアウト、テキスト、メディア、図形、情報に分かれます。新規コンポーネントではグローバルなテーマ変数を再利用し、ページごとに色や文字サイズを再定義しないようにします。',
      eyebrow: '03 · コンポーネントライブラリ',
      subtitle: '共通のテーマ変数を使い、ページごとのばらつきを防ぎます。',
      footer: '再利用可能なコンポーネント',
      columns: [
        'コンポーネント',
        '分類',
        '主な用途',
      ],
      rows: [
        [
          'TwoColumn / Grid',
          'レイアウト',
          '2列の比較、複数列のカード、コンテンツのグループ化',
        ],
        [
          'BulletList / TagList',
          'テキスト',
          '要点、技術タグ、機能概要',
        ],
        [
          'CodeBlock / ImageFigure',
          'メディア',
          'コード解説、フロー画像、画像と文章の説明',
        ],
        [
          'FlowDiagram / Timeline',
          '図形',
          '手順、実施経路、段階計画',
        ],
        [
          'DataTable / Callout',
          '情報',
          'パラメーター比較、結論の強調、リスクの提示',
        ],
      ],
      tags: [
        '統一テーマ',
        'TypeScript の型',
        'Vue Slots による拡張',
        '固定キャンバス対応',
      ],
    },
    en: {
      title: 'A component for every common pattern',
      section: 'Component system',
      duration: 'Component catalogue',
      notes: 'Components cover layout, text, media, diagrams, and information. New components should reuse global theme tokens instead of redefining colors and type scales on every slide.',
      eyebrow: '03 · Component library',
      subtitle: 'Shared theme tokens keep every slide visually consistent.',
      footer: 'Reusable components',
      columns: [
        'Component',
        'Category',
        'Typical use',
      ],
      rows: [
        [
          'TwoColumn / Grid',
          'Layout',
          'Two-column comparisons, card grids, and content groups',
        ],
        [
          'BulletList / TagList',
          'Text',
          'Key points, technology tags, and feature summaries',
        ],
        [
          'CodeBlock / ImageFigure',
          'Media',
          'Code walkthroughs, flow diagrams, and visual explanations',
        ],
        [
          'FlowDiagram / Timeline',
          'Diagrams',
          'Processes, implementation paths, and phased plans',
        ],
        [
          'DataTable / Callout',
          'Information',
          'Parameter comparisons, key conclusions, and risk notices',
        ],
      ],
      tags: [
        'Unified theme',
        'TypeScript types',
        'Extensible Vue Slots',
        'Fixed-canvas support',
      ],
    },
  },
})

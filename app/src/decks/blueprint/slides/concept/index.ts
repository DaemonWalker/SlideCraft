import { defineSlide } from '../../../../core/define'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'concept',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '统一语法，不等于统一内容形态',
      section: '讲解',
      duration: '标准讲解骨架',
      notes: '这一页内容高度约占可用空间的三分之二，density 为 auto 时会解析为 low：主流程、卡片与结论条组成一个整体视觉居中，标题与页脚保持不动。',
      eyebrow: '01 · 标准讲解页',
      subtitle: '低密度内容成组并视觉略偏上居中，结论条跟随主内容而不是钉在页脚上方。',
      footer: '工程蓝图主题示例',
      flow: [
        {
          title: '明确目标',
          description: '这一页先让观众理解什么',
        },
        {
          title: '给出主图',
          description: '只保留一个主要视觉中心',
        },
        {
          title: '补充解释',
          description: '卡片与说明退居次级',
        },
        {
          title: '收束结论',
          description: '一句话给出可记住的判断',
        },
      ],
      points: [
        {
          title: '同级同样式',
          description: '同级标题、正文和标签共用同一字阶，不随页面心情调整字号。',
        },
        {
          title: '颜色有含义',
          description: '主蓝表达当前重点，功能色只在成功、风险或工具语义出现时使用。',
        },
        {
          title: '少即是清晰',
          description: '不为填空拉高卡片或添加装饰，留白用来组织信息层级。',
        },
      ],
      conclusionLabel: '核心原则',
      conclusion: '视觉统一来自颜色、字阶和间距的一致，而不是把所有页面套成同一个模板。',
    },
    ja: {
      title: '構文の統一はレイアウトの均一化ではない',
      section: '解説',
      duration: '標準解説スケルトン',
      notes: 'コンテンツ高さが利用可能領域の約3分の2のため、density=auto では low に解決され、図・カード・結論がひとまとまりで視覚的に中央へ配置されます。',
      eyebrow: '01 · 標準解説ページ',
      subtitle: '低密度のページは内容をまとめてやや上寄りに中央配置し、結論はフッターではなく内容に続きます。',
      footer: 'ブループリント テーマ例',
      flow: [
        {
          title: '目的を明確化',
          description: '最初に伝えることを決める',
        },
        {
          title: '主図を提示',
          description: '主な視覚的中心は一つだけ',
        },
        {
          title: '補足説明',
          description: 'カードは従として配置',
        },
        {
          title: '結論にまとめる',
          description: '覚えてほしい判断を一文で',
        },
      ],
      points: [
        {
          title: '同階層は同じスタイル',
          description: '同階層の見出し・本文・ラベルは同じ文字サイズ階調を使います。',
        },
        {
          title: '色には意味を持たせる',
          description: '主青は重点、機能色は成功・リスク・ツールなどの意味がある時だけ使います。',
        },
        {
          title: '余白は整理のために',
          description: '空白を埋めるためにカードを伸ばしたり飾りを足したりしません。',
        },
      ],
      conclusionLabel: '基本原則',
      conclusion: '統一感は色・文字・間隔の一貫性から生まれ、すべてのページを同じ型にすることではありません。',
    },
    en: {
      title: 'Shared grammar does not mean identical layouts',
      section: 'Concept',
      duration: 'Standard skeleton',
      notes: 'This page uses about two thirds of the available height, so density="auto" resolves to "low": flow, cards, and conclusion form one group visually centered slightly high.',
      eyebrow: '01 · STANDARD LECTURE',
      subtitle: 'Low-density pages center the content group slightly high, while the conclusion follows the main content rather than the footer.',
      footer: 'Engineering Blueprint sample',
      flow: [
        {
          title: 'Set the goal',
          description: 'Decide what viewers should grasp first',
        },
        {
          title: 'Show the main visual',
          description: 'Keep a single primary focal point',
        },
        {
          title: 'Add explanation',
          description: 'Keep cards and notes secondary',
        },
        {
          title: 'Close with a takeaway',
          description: 'State one memorable judgment',
        },
      ],
      points: [
        {
          title: 'Same level, same scale',
          description: 'Peer headings, body text, and labels share one type scale across every page.',
        },
        {
          title: 'Color carries meaning',
          description: 'Primary blue marks focus; functional colors appear only for success, risk, or tools.',
        },
        {
          title: 'Whitespace organizes',
          description: 'Never stretch cards or add filler decoration just to occupy empty space.',
        },
      ],
      conclusionLabel: 'Core principle',
      conclusion: 'Consistency comes from shared color, type, and spacing rules—not forcing every page into one template.',
    },
  },
})

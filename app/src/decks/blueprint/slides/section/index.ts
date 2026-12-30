import { defineSlide } from '../../../../core/define'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'section',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '章节开始页',
      section: '章节',
      duration: '章节骨架',
      notes: '章节页使用深色背景和统一的编号、标题、导语层级，不使用章节专属颜色。',
      footer: '工程蓝图主题示例',
      heading: '从结构到运行视图',
      description: '带着一个问题进入本章：系统在正常链路与异常返回时分别做什么？',
      outline: [
        '核心节点与边界',
        '主流程与返回路径',
        '失败处理与校验',
      ],
    },
    ja: {
      title: '章の開始ページ',
      section: '章',
      duration: '章スケルトン',
      notes: '章ページはダーク背景に番号・見出し・リード文の固定階層を使い、章ごとの専用色は使いません。',
      footer: 'ブループリント テーマ例',
      heading: '構造から実行ビューへ',
      description: '本章の問い：正常系と異常系で、システムはそれぞれ何を行うのか？',
      outline: [
        'コアノードと境界',
        '主フローと戻り経路',
        '失敗処理と検証',
      ],
    },
    en: {
      title: 'Section opener',
      section: 'Section',
      duration: 'Section skeleton',
      notes: 'Section pages use the dark canvas with a fixed hierarchy of number, title, and guiding question. No per-section accent colors.',
      footer: 'Engineering Blueprint sample',
      heading: 'From structure to runtime views',
      description: 'Guiding question for this chapter: what does the system do along the happy path versus failure paths?',
      outline: [
        'Core nodes & boundaries',
        'Primary & return flows',
        'Failure handling & checks',
      ],
    },
  },
})

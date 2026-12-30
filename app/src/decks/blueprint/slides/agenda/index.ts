import { defineSlide } from '../../../../core/define'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'agenda',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '先看清结构，再进入细节',
      section: '目录',
      duration: '目录页骨架',
      notes: '目录页同组卡片等宽、等高、同结构，用编号和图标区分，不给同级卡片随机配色。',
      eyebrow: 'CONTENTS · 课程结构',
      subtitle: '同组卡片保持相同尺寸与结构，编号是主要识别元素。',
      footer: '工程蓝图主题示例',
      items: [
        {
          title: '概念与模型',
          description: '用统一术语和主流程建立共同认知，先确定本页唯一的视觉中心。',
        },
        {
          title: '系统与流程',
          description: '用节点、实线主流程和虚线返回路径表达组件之间的依赖与协作。',
        },
        {
          title: '对比与决策',
          description: '把方案差异放在同构的对照面板中，明确适用条件与风险边界。',
        },
        {
          title: '实践与验证',
          description: '把操作步骤、预期收获和检查项固定下来，形成可执行的练习。',
        },
      ],
      conclusionLabel: '阅读方式',
      conclusion: '每章只解决一类问题，跨页复用同一套术语、颜色和节点语义。',
    },
    ja: {
      title: '詳細の前に全体構造を把握する',
      section: '目次',
      duration: '目次スケルトン',
      notes: '目次カードは幅・高さ・構成を揃え、番号とアイコンで区別します。同列カードにランダムな色を付けません。',
      eyebrow: 'CONTENTS · コース構成',
      subtitle: '同じグループのカードは同じ寸法と構成にし、番号を主な識別子にします。',
      footer: 'ブループリント テーマ例',
      items: [
        {
          title: '概念とモデル',
          description: '統一された用語と主フローで共通認識を作り、ページの主役を一つ決めます。',
        },
        {
          title: 'システムとフロー',
          description: 'ノード、実線の主フロー、破線の戻り経路で依存関係と協調を表します。',
        },
        {
          title: '比較と意思決定',
          description: '同じ構造のパネルに案の違いを並べ、適用条件とリスク境界を明示します。',
        },
        {
          title: '実践と検証',
          description: '手順・期待できる成果・確認項目を固定し、実行可能な演習にします。',
        },
      ],
      conclusionLabel: '読み進め方',
      conclusion: '1章につき1つのテーマを扱い、用語・色・ノードの意味をページ間で共有します。',
    },
    en: {
      title: 'See the structure before diving into details',
      section: 'Agenda',
      duration: 'Agenda skeleton',
      notes: 'Agenda cards share the same width, height, and structure. Numbers and icons differentiate items instead of random colors.',
      eyebrow: 'CONTENTS · COURSE MAP',
      subtitle: 'Equal cards in a group share identical sizing and layout, with numbers as the primary identifier.',
      footer: 'Engineering Blueprint sample',
      items: [
        {
          title: 'Concepts & models',
          description: 'Establish shared vocabulary and a primary flow, then give the page one clear focal point.',
        },
        {
          title: 'Systems & flows',
          description: 'Use nodes, solid primary arrows, and dashed return paths to show dependencies and coordination.',
        },
        {
          title: 'Trade-offs & decisions',
          description: 'Place options in identical panels and spell out when each applies and where risks sit.',
        },
        {
          title: 'Practice & verification',
          description: 'Fix the placement of steps, expected outcomes, and checks so practice pages stay actionable.',
        },
      ],
      conclusionLabel: 'How to read',
      conclusion: 'Solve one kind of problem per chapter and reuse the same terms, colors, and node meanings throughout.',
    },
  },
})

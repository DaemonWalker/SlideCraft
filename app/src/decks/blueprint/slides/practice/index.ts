import { defineSlide } from '../../../../core/define'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'practice',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '动手练习：把一个乱页改成蓝图骨架',
      section: '实践',
      duration: '实践页骨架',
      notes: '这一页显式传入 density="low"，三张任务卡使用相同结构与图标容器，以编号和图标区分，不随机分配卡片颜色。',
      eyebrow: '06 · 实践与任务页',
      subtitle: '同组任务使用相同卡片结构，固定任务说明、预期收获和边界提示的位置。',
      footer: '工程蓝图主题示例',
      tasks: [
        {
          badge: 'TASK 01',
          title: '选定骨架',
          description: '从现有课件中挑一页标题、表格与结论挤在一起的页面，判断它的核心表达类型。',
          goal: '产出：明确它属于对比、流程还是代码骨架。',
        },
        {
          badge: 'TASK 02',
          title: '收敛组件与色彩',
          description: '改用对应布局与内容组件，把随机颜色收敛为主蓝加最多一种功能色。',
          goal: '产出：同组卡片同色，图节点身份一致。',
        },
        {
          badge: 'TASK 03',
          title: '检查密度与溢出',
          description: '保留 density="auto" 或按判断指定，切换中、日、英检查换行和溢出警告。',
          goal: '产出：控制台无 [SlideCraft] 溢出警告。',
        },
      ],
      conclusionLabel: '完成标准',
      conclusion: '页面在没有手写颜色覆盖的情况下，依然层级清楚、留白自然、结论紧跟内容。',
    },
    ja: {
      title: '演習：散らかったページをブループリントへ整える',
      section: '実践',
      duration: '実践スケルトン',
      notes: 'density="low" を明示指定。3つのタスクカードは同じ構造とアイコン枠を使い、番号とアイコンで区別します。',
      eyebrow: '06 · 実践タスクページ',
      subtitle: '同じグループのタスクは同じカード構造にし、説明・収穫・境界の位置を固定します。',
      footer: 'ブループリント テーマ例',
      tasks: [
        {
          badge: 'TASK 01',
          title: '骨格を選ぶ',
          description: '見出し・表・結論が混雑している既存ページを1枚選び、伝えたい核心の種類を判断します。',
          goal: '成果物：比較・フロー・コードのどの骨格か決める。',
        },
        {
          badge: 'TASK 02',
          title: '配色を収斂する',
          description: '対応するレイアウトとコンポーネントに置き換え、色を主青＋最大1色の機能色にまとめます。',
          goal: '成果物：カード色が揃い、ノードの意味が一貫している。',
        },
        {
          badge: 'TASK 03',
          title: '密度と溢出を確認',
          description: 'density="auto" または指定値を確認し、中・日・英で折り返しと警告をチェックします。',
          goal: '成果物：コンソールに [SlideCraft] の警告が出ないこと。',
        },
      ],
      conclusionLabel: '完了条件',
      conclusion: '個別の色上書きなしでも、階層が明確で余白が自然、結論が内容に沿って読める状態にします。',
    },
    en: {
      title: 'Hands-on: turn a messy slide into a blueprint',
      section: 'Practice',
      duration: 'Practice skeleton',
      notes: 'This page passes density="low" explicitly. Task cards share one structure and icon container, differentiated by number and icon rather than color.',
      eyebrow: '06 · PRACTICE & TASKS',
      subtitle: 'Peer tasks share card structure with fixed positions for description, outcome, and boundaries.',
      footer: 'Engineering Blueprint sample',
      tasks: [
        {
          badge: 'TASK 01',
          title: 'Pick a skeleton',
          description: 'Find a crowded existing slide with headings, a table, and a conclusion, then name its core message type.',
          goal: 'Outcome: classify it as comparison, flow, or code.',
        },
        {
          badge: 'TASK 02',
          title: 'Converge colors',
          description: 'Rebuild it with the matching layout and content components, limiting color to blue plus at most one functional tone.',
          goal: 'Outcome: peer cards share color and node roles stay consistent.',
        },
        {
          badge: 'TASK 03',
          title: 'Check density & overflow',
          description: 'Keep density="auto" or set it deliberately, then switch ZH, JA, and EN to inspect wrapping and warnings.',
          goal: 'Outcome: zero [SlideCraft] overflow warnings in the console.',
        },
      ],
      conclusionLabel: 'Done when',
      conclusion: 'The slide reads with clear hierarchy, natural whitespace, and a content-following conclusion—without local color overrides.',
    },
  },
})

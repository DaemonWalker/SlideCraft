import { defineSlide } from '../../../../core/define'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'architecture',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '用节点身份表达架构角色',
      section: '架构',
      duration: '流程与架构骨架',
      notes: '主蓝节点表示核心服务，青绿描边表示外部工具或集成能力，中性灰节点表示输入与存储；连线默认主蓝实线，不依赖随机颜色区分节点。',
      eyebrow: '02 · 流程与架构页',
      caption: '典型服务调用与外部集成结构（蓝图图例）',
      footer: '工程蓝图主题示例',
      nodeTexts: [
        {
          title: '调用方',
          description: '浏览器或客户端',
        },
        {
          title: '接入网关',
          description: '鉴权与请求路由',
        },
        {
          title: '核心服务',
          description: '业务规则与编排',
        },
        {
          title: '外部工具',
          description: '第三方集成能力',
        },
        {
          title: '数据存储',
          description: '持久化记录',
        },
      ],
      noteItems: [
        {
          title: '核心链路',
          body: '左到右实线箭头构成主流程，不在同页混用多套箭头。',
        },
        {
          title: '外部边界',
          body: '青绿描边节点标出外部工具，返回数据可用虚线表达。',
        },
        {
          title: '辅助说明',
          body: '用编号说明带补充细节，不与主图争夺视觉中心。',
        },
      ],
      conclusionLabel: '图示约定',
      conclusion: '相同概念跨页面保持相同颜色、形状和标签方式，状态判断同时借助文字标签。',
    },
    ja: {
      title: 'ノードの見た目で役割を表す',
      section: 'アーキテクチャ',
      duration: '構成図スケルトン',
      notes: '主青ノードはコアサービス、青緑の枠は外部ツールや連携、グレーノードは入力とストレージを表します。',
      eyebrow: '02 · フローとアーキテクチャ',
      caption: '一般的なサービス呼び出しと外部連携（ブループリント凡例）',
      footer: 'ブループリント テーマ例',
      nodeTexts: [
        {
          title: '呼び出し元',
          description: 'ブラウザ・クライアント',
        },
        {
          title: 'ゲートウェイ',
          description: '認証とルーティング',
        },
        {
          title: 'コアサービス',
          description: '業務ルールと制御',
        },
        {
          title: '外部ツール',
          description: '外部連携機能',
        },
        {
          title: 'データストア',
          description: '永続化データ',
        },
      ],
      noteItems: [
        {
          title: '主な経路',
          body: '左から右への実線矢印を主フローとし、矢印表現を混在させません。',
        },
        {
          title: '外部境界',
          body: '青緑の枠で外部ツールを示し、データの戻りは破線で表せます。',
        },
        {
          title: '補足説明',
          body: '番号付き説明帯で補足し、主図の視線を邪魔しません。',
        },
      ],
      conclusionLabel: '図の約束',
      conclusion: '同じ概念はページをまたいで同じ色・形・ラベル方式を使い、色だけに頼らない表現を心がけます。',
    },
    en: {
      title: 'Let node identity express architecture roles',
      section: 'Architecture',
      duration: 'Architecture skeleton',
      notes: 'Blue nodes mark core services, teal-outlined nodes mark external tools or integrations, and neutral gray nodes mark inputs and storage.',
      eyebrow: '02 · FLOW & ARCHITECTURE',
      caption: 'Typical service call and external integration (blueprint legend)',
      footer: 'Engineering Blueprint sample',
      nodeTexts: [
        {
          title: 'Caller',
          description: 'Browser or client app',
        },
        {
          title: 'API gateway',
          description: 'Auth and request routing',
        },
        {
          title: 'Core service',
          description: 'Business rules and orchestration',
        },
        {
          title: 'External tools',
          description: 'Third-party capabilities',
        },
        {
          title: 'Data store',
          description: 'Persistent records',
        },
      ],
      noteItems: [
        {
          title: 'Primary path',
          body: 'Left-to-right solid arrows form the main flow without mixing arrow styles.',
        },
        {
          title: 'External boundary',
          body: 'Teal outlines mark external tools; dashed lines can show returned data.',
        },
        {
          title: 'Side notes',
          body: 'A numbered note strip adds detail without competing with the diagram.',
        },
      ],
      conclusionLabel: 'Diagram convention',
      conclusion: 'Keep the same color, shape, and labeling for the same concept across pages, and never rely on color alone.',
    },
  },
})

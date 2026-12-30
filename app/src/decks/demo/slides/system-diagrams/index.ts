import { defineSlide } from '../../../../core/define'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'system-diagrams',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '用声明式数据描述系统结构',
      section: '开发培训组件',
      duration: '架构与时序',
      notes: 'ArchitectureDiagram 使用逻辑坐标放置节点，SequenceDiagram 根据参与者和消息自动计算布局。',
      eyebrow: '06 · 架构与时序',
      subtitle: '架构图表达静态依赖，时序图表达一次调用的动态过程。',
      footer: 'SVG · 离线渲染',
      architecture: {
        caption: '订单服务架构',
        nodes: [
          {
            id: 'client',
            title: 'Web 客户端',
            description: 'Vue 应用',
          },
          {
            id: 'gateway',
            title: 'API 网关',
            description: '鉴权与路由',
          },
          {
            id: 'orders',
            title: '订单服务',
            description: '业务处理',
          },
          {
            id: 'queue',
            title: '消息队列',
            description: '订单事件',
          },
          {
            id: 'database',
            title: '订单数据库',
            description: '持久化',
          },
        ],
        edges: [
          {
            from: 'client',
            to: 'gateway',
            label: 'HTTPS',
          },
          {
            from: 'gateway',
            to: 'orders',
            label: 'REST',
          },
          {
            from: 'orders',
            to: 'queue',
            label: '发布事件',
            route: 'orthogonal',
          },
          {
            from: 'orders',
            to: 'database',
            label: 'SQL',
            tone: 'success',
          },
        ],
      },
      sequence: {
        caption: '创建订单调用时序',
        participants: [
          {
            id: 'client',
            title: '客户端',
            tone: 'default',
          },
          {
            id: 'orders',
            title: '订单服务',
            subtitle: 'Order API',
            tone: 'accent',
          },
          {
            id: 'database',
            title: '数据库',
            subtitle: 'PostgreSQL',
            tone: 'success',
          },
        ],
        messages: [
          {
            from: 'client',
            to: 'orders',
            label: 'POST /orders',
            type: 'sync',
          },
          {
            from: 'orders',
            to: 'database',
            label: 'INSERT order',
            type: 'sync',
          },
          {
            from: 'database',
            to: 'orders',
            label: 'orderId',
            type: 'return',
          },
          {
            from: 'orders',
            to: 'client',
            label: '201 Created',
            type: 'return',
          },
        ],
      },
    },
    ja: {
      title: '宣言的なデータでシステム構造を記述',
      section: '開発者向けコンポーネント',
      duration: 'アーキテクチャとシーケンス',
      notes: 'ArchitectureDiagram は論理座標でノードを配置し、SequenceDiagram は参加者とメッセージから自動でレイアウトを計算します。',
      eyebrow: '06 · アーキテクチャとシーケンス',
      subtitle: '静的な依存関係はアーキテクチャ図、動的な呼び出しはシーケンス図で表現します。',
      footer: 'SVG · オフライン描画',
      architecture: {
        caption: '注文サービスのアーキテクチャ',
        nodes: [
          {
            id: 'client',
            title: 'Web クライアント',
            description: 'Vue アプリ',
          },
          {
            id: 'gateway',
            title: 'API ゲートウェイ',
            description: '認証とルーティング',
          },
          {
            id: 'orders',
            title: '注文サービス',
            description: 'ビジネス処理',
          },
          {
            id: 'queue',
            title: 'メッセージキュー',
            description: '注文イベント',
          },
          {
            id: 'database',
            title: '注文データベース',
            description: '永続化',
          },
        ],
        edges: [
          {
            from: 'client',
            to: 'gateway',
            label: 'HTTPS',
          },
          {
            from: 'gateway',
            to: 'orders',
            label: 'REST',
          },
          {
            from: 'orders',
            to: 'queue',
            label: 'イベント発行',
            route: 'orthogonal',
          },
          {
            from: 'orders',
            to: 'database',
            label: 'SQL',
            tone: 'success',
          },
        ],
      },
      sequence: {
        caption: '注文作成の呼び出しシーケンス',
        participants: [
          {
            id: 'client',
            title: 'クライアント',
            tone: 'default',
          },
          {
            id: 'orders',
            title: '注文サービス',
            subtitle: 'Order API',
            tone: 'accent',
          },
          {
            id: 'database',
            title: 'データベース',
            subtitle: 'PostgreSQL',
            tone: 'success',
          },
        ],
        messages: [
          {
            from: 'client',
            to: 'orders',
            label: 'POST /orders',
            type: 'sync',
          },
          {
            from: 'orders',
            to: 'database',
            label: 'INSERT order',
            type: 'sync',
          },
          {
            from: 'database',
            to: 'orders',
            label: 'orderId',
            type: 'return',
          },
          {
            from: 'orders',
            to: 'client',
            label: '201 Created',
            type: 'return',
          },
        ],
      },
    },
    en: {
      title: 'Describe system structure with declarative data',
      section: 'Developer components',
      duration: 'Architecture and sequence',
      notes: 'ArchitectureDiagram positions nodes in logical coordinates, while SequenceDiagram calculates its layout from participants and messages.',
      eyebrow: '06 · Architecture and sequence',
      subtitle: 'Use an architecture diagram for static dependencies and a sequence diagram for a dynamic call flow.',
      footer: 'SVG · Offline rendering',
      architecture: {
        caption: 'Order service architecture',
        nodes: [
          {
            id: 'client',
            title: 'Web client',
            description: 'Vue application',
          },
          {
            id: 'gateway',
            title: 'API gateway',
            description: 'Auth and routing',
          },
          {
            id: 'orders',
            title: 'Order service',
            description: 'Business logic',
          },
          {
            id: 'queue',
            title: 'Message queue',
            description: 'Order events',
          },
          {
            id: 'database',
            title: 'Order database',
            description: 'Persistence',
          },
        ],
        edges: [
          {
            from: 'client',
            to: 'gateway',
            label: 'HTTPS',
          },
          {
            from: 'gateway',
            to: 'orders',
            label: 'REST',
          },
          {
            from: 'orders',
            to: 'queue',
            label: 'Publish event',
            route: 'orthogonal',
          },
          {
            from: 'orders',
            to: 'database',
            label: 'SQL',
            tone: 'success',
          },
        ],
      },
      sequence: {
        caption: 'Create-order call sequence',
        participants: [
          {
            id: 'client',
            title: 'Client',
            tone: 'default',
          },
          {
            id: 'orders',
            title: 'Order service',
            subtitle: 'Order API',
            tone: 'accent',
          },
          {
            id: 'database',
            title: 'Database',
            subtitle: 'PostgreSQL',
            tone: 'success',
          },
        ],
        messages: [
          {
            from: 'client',
            to: 'orders',
            label: 'POST /orders',
            type: 'sync',
          },
          {
            from: 'orders',
            to: 'database',
            label: 'INSERT order',
            type: 'sync',
          },
          {
            from: 'database',
            to: 'orders',
            label: 'orderId',
            type: 'return',
          },
          {
            from: 'orders',
            to: 'client',
            label: '201 Created',
            type: 'return',
          },
        ],
      },
    },
  },
})

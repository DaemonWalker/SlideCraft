import { defineSlide } from '../../../../core/define'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'api-design',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '把请求与响应放在同一页讲解',
      section: '开发培训组件',
      duration: '接口设计',
      notes: '通过创建订单接口展示 RequestResponse，对照说明请求头、请求体、状态码和响应体。',
      eyebrow: '05 · 接口设计',
      subtitle: '对照展示 HTTP 方法、请求头、状态码和 JSON 消息体。',
      footer: 'POST /api/orders',
      caption: '创建订单：201 Created',
      requestDescription: '提交客户编号和商品明细，创建一笔待处理订单。',
    },
    ja: {
      title: 'リクエストとレスポンスを1ページで解説',
      section: '開発者向けコンポーネント',
      duration: 'API 設計',
      notes: '注文作成 API を例に RequestResponse を使い、ヘッダー、ボディ、ステータスコードを対比しながら説明します。',
      eyebrow: '05 · API 設計',
      subtitle: 'HTTP メソッド、ヘッダー、ステータスコード、JSON ボディを対比表示します。',
      footer: 'POST /api/orders',
      caption: '注文作成：201 Created',
      requestDescription: '顧客 ID と商品明細を送信し、処理待ちの注文を作成します。',
    },
    en: {
      title: 'Explain requests and responses side by side',
      section: 'Developer components',
      duration: 'API design',
      notes: 'Use the create-order API to demonstrate RequestResponse and explain request headers, payloads, status codes, and response bodies.',
      eyebrow: '05 · API design',
      subtitle: 'Compare HTTP methods, headers, status codes, and JSON payloads in one view.',
      footer: 'POST /api/orders',
      caption: 'Create an order: 201 Created',
      requestDescription: 'Submit a customer ID and line items to create a pending order.',
    },
  },
})

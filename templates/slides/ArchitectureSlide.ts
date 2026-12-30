import { defineSlide } from '@slidecraft/core'
import SlideComponent from './ArchitectureSlide.vue'

export default defineSlide({
  id: 'template-architecture',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '订单系统请求链路',
      section: '系统架构',
      eyebrow: '05 · 系统架构',
      subtitle: '搭配 theme: engineering-blueprint 使用效果更佳',
      caption: '从入口到持久化的主链路',
      nodes: [
        { id: 'client', title: 'Web 客户端', x: 220, y: 180, kind: 'client', icon: 'browser' },
        { id: 'gateway', title: 'API 网关', x: 620, y: 180, kind: 'service' },
        { id: 'order', title: '订单服务', x: 1020, y: 180, kind: 'service' },
        { id: 'db', title: '订单数据库', x: 1400, y: 180, kind: 'database', icon: 'database' },
      ],
      edges: [
        { from: 'client', to: 'gateway' },
        { from: 'gateway', to: 'order' },
        { from: 'order', to: 'db' },
      ],
      calloutLabel: '边界说明',
      callout: '网关统一鉴权，订单服务只处理核心业务规则。',
      footer: 'SlideCraft 公共模板',
    },
  },
})

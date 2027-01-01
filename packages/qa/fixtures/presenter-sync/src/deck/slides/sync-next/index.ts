import { defineSlide } from '@slidecraft/core'
import SyncNextSlide from './SyncNextSlide.vue'

export default defineSlide({
  id: 'sync-next',
  component: SyncNextSlide,
  content: {
    'zh-CN': {
      title: '下一页预览隔离页',
      section: '同步测试',
      duration: '1 分钟',
      notes: '下一页备注。',
    },
    en: {
      title: 'Next slide preview isolation',
      section: 'Sync test',
      duration: '1 min',
      notes: 'Next notes.',
    },
  },
})

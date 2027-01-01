import { defineSlide } from '@slidecraft/core'
import SyncMainSlide from './SyncMainSlide.vue'

export default defineSlide({
  id: 'sync-main',
  component: SyncMainSlide,
  content: {
    'zh-CN': {
      title: '双屏交互同步主页',
      section: '同步测试',
      duration: '2 分钟',
      subtitle: '步进、页签与图片预览同步验证',
      notes: '主讲备注：交互同步。',
      s1: '同步步骤一',
      s2: '同步步骤二',
      s3: '同步步骤三',
    },
    en: {
      title: 'Dual-screen interaction sync main',
      section: 'Sync test',
      duration: '2 min',
      subtitle: 'Step, tab and preview sync verification',
      notes: 'Speaker note: interaction sync.',
      s1: 'Sync step one',
      s2: 'Sync step two',
      s3: 'Sync step three',
    },
  },
})

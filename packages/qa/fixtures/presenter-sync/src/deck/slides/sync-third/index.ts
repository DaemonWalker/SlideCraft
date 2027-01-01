import { defineSlide } from '@slidecraft/core'
import SyncThirdSlide from './SyncThirdSlide.vue'

export default defineSlide({
  id: 'sync-third',
  component: SyncThirdSlide,
  content: {
    'zh-CN': { title: '第三页重连目标', section: '同步测试', duration: '1 分钟', notes: '第三页备注。' },
    en: { title: 'Third slide reconnect target', section: 'Sync test', duration: '1 min', notes: 'Third notes.' },
  },
})

import { defineSlide } from '@slidecraft/core'
import SlideComponent from './DataTableSlide.vue'

export default defineSlide({
  id: 'template-data-table',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '接口响应指标对比',
      section: '数据说明',
      eyebrow: '04 · 数据说明',
      subtitle: '单一主表配一条结论',
      caption: '近三次压测汇总',
      columns: ['指标', '基线', '当前版本', '变化'],
      rows: [
        ['P95 延迟', '180 ms', '112 ms', '-38%'],
        ['吞吐量', '1,200 RPS', '1,850 RPS', '+54%'],
        ['错误率', '0.4%', '0.1%', '-0.3 pp'],
      ],
      calloutLabel: '验证结论',
      callout: '三项核心指标均达到发布门槛。',
      footer: 'SlideCraft 公共模板',
    },
  },
})

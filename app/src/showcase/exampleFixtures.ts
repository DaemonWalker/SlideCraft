import type { CatalogId } from './catalog'
import type { DiffLine } from '@slidecraft/core'

export const supportedComponentIds = {
  'two-column': true,
  'grid': true,
  'stack': true,
  'title-layout': true,
  'section-layout': true,
  'comparison-layout': true,
  'process-layout': true,
  'tab-panel': true,
  'bullet-list': true,
  'tag-list': true,
  'metric': true,
  'card': true,
  'callout': true,
  'attachment-download': true,
  'code-block': true,
  'example-flow': true,
  'data-highlight': true,
  'code-diff': true,
  'terminal-block': true,
  'config-block': true,
  'request-response': true,
  'image-figure': true,
  'data-table': true,
  'architecture-diagram': true,
  'sequence-diagram': true,
  'cycle-diagram': true,
  'flow-diagram': true,
  'timeline': true,
  'step-reveal': true,
  'typewriter-text': true,
} satisfies Record<CatalogId, true>

export const sourceCode = `import { createApp } from 'vue'
import App from './App.vue'
import { Slide } from '@slidecraft/core'

const app = createApp(App)
app.mount('#app')`

export const flowInput = `{
  "name": "ada",
  "tags": ["a", "b"]
}`
export const flowTransform = `{
  name: upper(input.name),
  tagCount: sizeOf(input.tags)
}`
export const flowOutput = `{
  "name": "ADA",
  "tagCount": 2
}`

export const structuredData = `{
  "user": {
    "name": "Ada",
    "address": {
      "city": "London",
      "zip": "10001"
    }
  },
  "items": [
    { "id": 1 },
    { "id": 2 }
  ]
}`

export const javascriptCode = `export async function createOrder(request) {
  const response = await api.post('/orders', request)
  return response.data
}`

export const typescriptCode = `interface OrderRequest {
  customerId: string
  items: Array<{ sku: string; quantity: number }>
}

export async function createOrder(request: OrderRequest) {
  const response = await api.post<Order>('/orders', request)
  return response.data
}`

export const diffLines: DiffLine[] = [
  { content: 'export const renderSlide = (slide) => {' },
  { type: 'removed', content: '  return `<article>${slide}</article>`' },
  { type: 'added', content: '  return h(Slide, slide.props, slide.content)' },
  { type: 'added', content: '  // Reuse the shared page component' },
  { content: '}' },
]

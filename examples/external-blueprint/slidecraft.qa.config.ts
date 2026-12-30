// 仅供 @slidecraft/qa 在 Node 侧加载；不要在 src/main.ts 或 src/deck/** 中 import 本文件。
export default {
  locales: ['zh-CN', 'ja', 'en'],
  baselineFile: 'qa-baseline.json',
  typography: {
    enabled: true,
    preset: 'engineering-blueprint',
  },
  probes: [
    {
      name: 'slide-title-position',
      selector: '.slide__title',
      pages: [2, 4, 5, 6, 7, 8, 9],
      fields: ['top', 'left', 'width'],
    },
    {
      name: 'content-to-title-gap',
      selector: '.slide__content',
      pages: [2, 4, 5, 6, 7, 8, 9],
      fields: ['top'],
      spacing: { selector: '.slide__title', axis: 'vertical' },
    },
  ],
  snapshot: {
    file: 'qa-snapshot.json',
  },
}

import { defineDeck } from '@slidecraft/core'
import coverSlide from './CoverSlide'
import bulletSlide from './BulletSlide'
import twoColumnSlide from './TwoColumnSlide'
import codeExplainSlide from './CodeExplainSlide'
import dataTableSlide from './DataTableSlide'
import architectureSlide from './ArchitectureSlide'
import customSlide from './CustomSlide'

export {
  coverSlide,
  bulletSlide,
  twoColumnSlide,
  codeExplainSlide,
  dataTableSlide,
  architectureSlide,
  customSlide,
}

export const templateSlides = [
  coverSlide,
  bulletSlide,
  twoColumnSlide,
  codeExplainSlide,
  dataTableSlide,
  architectureSlide,
  customSlide,
]

/**
 * 示例预览课件：演示 theme: 'engineering-blueprint' 与模板 density 搭配。
 * 普通主题预览时把 theme 改为 'default' 或省略即可。
 */
export const templateExampleDeck = defineDeck({
  id: 'slidecraft-template-examples',
  theme: 'engineering-blueprint',
  defaultLocale: 'zh-CN',
  locales: ['zh-CN', 'en'],
  messages: {
    'zh-CN': { title: 'SlideCraft 公共页面模板', subtitle: '7 类常用页面骨架' },
    en: { title: 'SlideCraft Slide Templates' },
  },
  slides: templateSlides,
})

import { defineSlide } from '../../../../core/define'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'cover',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '用组件，构建你的下一套课件',
      section: '开场',
      duration: '框架概览',
      notes: '介绍 SlideCraft 的定位：源码阶段使用 Vue 组件提高复用性，交付阶段生成一个可以离线打开的 HTML 文件。',
      eyebrow: '组件驱动的演示',
      badge: '离线 · 组件化 · 单文件',
      headingBefore: '用组件，构建你的',
      headingAccent: '下一套课件',
      description: '像搭建页面一样制作幻灯片，像发送文档一样交付一个 HTML 文件。',
      footer: 'Vue 3 + TypeScript + Vite',
      blueprintAlt: '由多个内容组件组成的幻灯片示意图',
    },
    ja: {
      title: 'コンポーネントで作る、次のプレゼンテーション',
      section: 'はじめに',
      duration: 'フレームワーク概要',
      notes: 'SlideCraft の位置づけを紹介します。ソースでは Vue コンポーネントで再利用性を高め、配布時にはオフラインで開ける単一 HTML ファイルを生成します。',
      eyebrow: 'COMPONENT-DRIVEN PRESENTATION',
      badge: 'オフライン · コンポーネント · 単一ファイル',
      headingBefore: 'コンポーネントで作る、',
      headingAccent: '次のプレゼンテーション',
      description: 'ページを組み立てるようにスライドを作成し、文書を送るように1つの HTML ファイルで共有できます。',
      footer: 'Vue 3 + TypeScript + Vite',
      blueprintAlt: '複数のコンテンツコンポーネントで構成されたスライドのイラスト',
    },
    en: {
      title: 'Build your next presentation with components',
      section: 'Introduction',
      duration: 'Framework overview',
      notes: 'Introduce the purpose of SlideCraft: Vue components keep source content reusable, while the deliverable is a single HTML file that works offline.',
      eyebrow: 'COMPONENT-DRIVEN PRESENTATION',
      badge: 'Offline · Components · Single file',
      headingBefore: 'Build your next',
      headingAccent: 'presentation with components',
      description: 'Create slides like composing a web page, then share them as easily as sending one HTML document.',
      footer: 'Vue 3 + TypeScript + Vite',
      blueprintAlt: 'A slide composed of multiple content components',
    },
  },
})

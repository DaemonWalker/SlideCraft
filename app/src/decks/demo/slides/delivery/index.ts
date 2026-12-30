import { defineSlide } from '../../../../core/define'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'delivery',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '一套框架，完成整个制作流程',
      section: '开始使用',
      duration: '构建交付',
      notes: '制作新课件时复制 decks/demo，修改页面和注册信息。运行 npm run build:offline 后，dist/index.html 就是可发送的单文件版本。',
      eyebrow: '08 · 从开发到交付',
      heading: '一套框架，完成整个制作流程',
      subtitle: '源码保持组件化，交付保持简单。',
      steps: [
        {
          meta: 'STEP 01',
          title: '编写页面',
          description: '组合 Slide 与常用内容组件。',
        },
        {
          meta: 'STEP 02',
          title: '注册课件',
          description: '配置标题、章节和讲师备注。',
        },
        {
          meta: 'STEP 03',
          title: '本地预览',
          description: '检查缩放、溢出和翻页交互。',
        },
        {
          meta: 'STEP 04',
          title: '构建交付',
          description: '生成可离线打开的单文件 HTML。',
        },
      ],
      commandLabel: '构建命令',
      footerRight: '单文件离线版',
    },
    ja: {
      title: '1つのフレームワークで制作プロセスを完結',
      section: '使い始める',
      duration: 'ビルドと配布',
      notes: '新しい教材を作るときは decks/demo をコピーし、ページと登録情報を変更します。npm run build:offline を実行すると、配布できる dist/index.html が生成されます。',
      eyebrow: '08 · 開発から配布まで',
      heading: '1つのフレームワークで制作プロセスを完結',
      subtitle: 'ソースはコンポーネント化し、配布はシンプルに。',
      steps: [
        {
          meta: 'STEP 01',
          title: 'ページを作成',
          description: 'Slide とコンテンツコンポーネントを組み合わせます。',
        },
        {
          meta: 'STEP 02',
          title: '教材を登録',
          description: 'タイトル、セクション、発表者ノートを設定します。',
        },
        {
          meta: 'STEP 03',
          title: 'ローカルで確認',
          description: '拡大縮小、はみ出し、ページ操作を確認します。',
        },
        {
          meta: 'STEP 04',
          title: 'ビルドして配布',
          description: 'オフラインで開ける単一 HTML を生成します。',
        },
      ],
      commandLabel: 'ビルドコマンド',
      footerRight: '単一ファイルオフライン版',
    },
    en: {
      title: 'One framework for the entire authoring workflow',
      section: 'Get started',
      duration: 'Build and deliver',
      notes: 'To create a new deck, copy decks/demo and edit its slides and registration. Run npm run build:offline to generate the shareable dist/index.html file.',
      eyebrow: '08 · From source to delivery',
      heading: 'One framework for the entire authoring workflow',
      subtitle: 'Keep source code componentized and delivery simple.',
      steps: [
        {
          meta: 'STEP 01',
          title: 'Author slides',
          description: 'Compose Slide with reusable content components.',
        },
        {
          meta: 'STEP 02',
          title: 'Register the deck',
          description: 'Configure titles, sections, and speaker notes.',
        },
        {
          meta: 'STEP 03',
          title: 'Preview locally',
          description: 'Check scaling, overflow, and slide navigation.',
        },
        {
          meta: 'STEP 04',
          title: 'Build and deliver',
          description: 'Generate a single HTML file that works offline.',
        },
      ],
      commandLabel: 'Build command',
      footerRight: 'Single-file offline edition',
    },
  },
})

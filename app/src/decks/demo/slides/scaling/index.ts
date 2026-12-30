import { defineSlide } from '../../../../core/define'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'scaling',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '只缩小，不放大',
      section: '核心设计',
      duration: '缩放规则',
      notes: '可用空间由外层容器测量，并扣除工具栏、导航栏和内边距。全屏时隐藏这些区域，让 1920 × 1080 屏幕可以实现 1:1 显示。',
      eyebrow: '07 · 缩放策略',
      subtitle: '既保证小窗口完整显示，也避免大屏拉伸图片和文字。',
      footer: '最大缩放比例为 1',
      flow: [
        {
          title: '较小窗口',
          description: '按空间等比缩小',
        },
        {
          title: '1920 × 1080',
          description: '保持 1:1 原始尺寸',
        },
        {
          title: '更大窗口',
          description: '原始尺寸居中留空',
        },
      ],
      formulaCaption: '唯一缩放公式',
      calloutTitle: '三条不变原则',
      calloutBody: '不变形、不裁剪、不重排。窗口变化只影响最外层缩放比例，不改变任何组件的内部布局。',
    },
    ja: {
      title: '縮小のみ、拡大はしない',
      section: 'コア設計',
      duration: '拡大縮小ルール',
      notes: '利用可能な領域は外側のコンテナで測定し、ツールバー、ナビゲーション、余白を差し引きます。全画面ではこれらを非表示にするため、1920 × 1080 の画面で 1:1 表示できます。',
      eyebrow: '07 · 拡大縮小戦略',
      subtitle: '小さなウィンドウでは全体を表示し、大画面では画像と文字の引き伸ばしを防ぎます。',
      footer: '最大拡大率は 1',
      flow: [
        {
          title: '小さなウィンドウ',
          description: '領域に合わせて等比縮小',
        },
        {
          title: '1920 × 1080',
          description: '1:1 の原寸を維持',
        },
        {
          title: '大きなウィンドウ',
          description: '原寸のまま中央に配置',
        },
      ],
      formulaCaption: '唯一の拡大縮小式',
      calloutTitle: '変えない3つの原則',
      calloutBody: '歪めない、切り取らない、再配置しない。ウィンドウの変化は最外層の拡大率だけに影響し、コンポーネント内部のレイアウトは変わりません。',
    },
    en: {
      title: 'Scale down, never up',
      section: 'Core design',
      duration: 'Scaling rules',
      notes: 'The outer container measures available space after toolbars, navigation, and padding. These regions are hidden in fullscreen, allowing a 1920 × 1080 display to show the canvas at 1:1.',
      eyebrow: '07 · Scaling strategy',
      subtitle: 'Fit smaller windows without enlarging images and text on larger displays.',
      footer: 'Maximum scale is 1',
      flow: [
        {
          title: 'Smaller window',
          description: 'Scale down to fit the available space',
        },
        {
          title: '1920 × 1080',
          description: 'Preserve the original 1:1 size',
        },
        {
          title: 'Larger window',
          description: 'Center at original size with space around it',
        },
      ],
      formulaCaption: 'The only scaling formula',
      calloutTitle: 'Three invariants',
      calloutBody: 'No distortion, clipping, or reflow. Window changes only affect the outer scale, never the internal layout of a component.',
    },
  },
})

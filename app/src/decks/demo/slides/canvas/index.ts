import { defineSlide } from '../../../../core/define'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'canvas',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '一种设计尺寸，稳定呈现在每个窗口',
      section: '核心设计',
      duration: '画布与缩放',
      notes: '所有页面都按 1920 × 1080 设计。强调最大缩放比例为 1，大窗口不会继续放大，小窗口会完整缩小。',
      eyebrow: '01 · 固定画布',
      subtitle: '页面内部永不重排，缩放只发生在最外层画布。',
      footer: '核心原则',
      metricDescription: '所有组件都基于同一个逻辑坐标系。',
      bullets: [
        '小窗口：完整等比缩小',
        '标准窗口：原始尺寸显示',
        '更大窗口：居中并保留空白',
      ],
      imageAlt: '固定画布在窗口内居中缩放',
      imageCaption: 'SlideViewport 统一处理缩放、居中与留空',
    },
    ja: {
      title: '1つの設計サイズで、すべてのウィンドウに安定表示',
      section: 'コア設計',
      duration: 'キャンバスと拡大縮小',
      notes: 'すべてのページを 1920 × 1080 で設計します。最大拡大率は 1 で、大きなウィンドウでも拡大せず、小さなウィンドウでは全体を縮小します。',
      eyebrow: '01 · 固定キャンバス',
      subtitle: 'ページ内のレイアウトは変えず、最外層のキャンバスだけを拡大縮小します。',
      footer: '基本原則',
      metricDescription: 'すべてのコンポーネントが同じ論理座標系を使用します。',
      bullets: [
        '小さなウィンドウ：全体を等比縮小',
        '標準ウィンドウ：原寸で表示',
        '大きなウィンドウ：中央に配置し余白を確保',
      ],
      imageAlt: 'ウィンドウ内で中央に拡大縮小される固定キャンバス',
      imageCaption: 'SlideViewport が拡大縮小、中央配置、余白を一括処理',
    },
    en: {
      title: 'One design size, consistent in every window',
      section: 'Core design',
      duration: 'Canvas and scaling',
      notes: 'Every slide is designed at 1920 × 1080. The maximum scale is 1: larger windows never enlarge the canvas, while smaller windows shrink it as a whole.',
      eyebrow: '01 · Fixed canvas',
      subtitle: 'Content never reflows. Only the outer canvas is scaled.',
      footer: 'Core principle',
      metricDescription: 'Every component uses the same logical coordinate system.',
      bullets: [
        'Smaller windows: scale down proportionally',
        'Target window: show at the original size',
        'Larger windows: center with surrounding space',
      ],
      imageAlt: 'A fixed canvas centered and scaled inside a window',
      imageCaption: 'SlideViewport handles scaling, centering, and surrounding space',
    },
  },
})

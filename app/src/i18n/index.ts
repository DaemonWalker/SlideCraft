import { reactive, ref, watch } from 'vue'
import { showcaseMessages } from './showcase'
import type { DeckDefinition, Locale, MessageValue, SlideDefinition } from '../core/types'

export const locales = ['zh-CN', 'ja', 'en'] as const
export type { Locale } from '../core/types'
export type { MessageValue } from '../core/types'

type MessageTree = { [key: string]: MessageValue }

const zhCN: MessageTree = {
  showcase: showcaseMessages['zh-CN'],
  decks: {},
  app: {
    subtitle: '组件化 HTML 幻灯片框架',
    overview: '总览',
    notes: '备注',
    fullscreen: '全屏',
    exitFullscreen: '退出全屏',
    help: '快捷键',
    language: '切换语言',
    openImage: '放大图片',
    closeImage: '关闭图片预览',
    imagePreview: '图片预览',
    download: '下载附件',
    downloadAttachment: '下载附件 {fileName}',
    attachmentDownloadFailed: '附件下载失败，请重试。',
    stepReveal: {
      previous: '上一步',
      next: '下一步',
      status: '已显现第 {current} 步，共 {total} 步',
    },
    previous: '上一页',
    next: '下一页',
    close: '关闭弹层',
    overviewTitle: '幻灯片总览',
    notesTitle: '讲师备注',
    helpTitle: '键盘快捷键',
    navigationLabel: '幻灯片导航',
    stageLabel: '幻灯片演示区域',
    toolbarLabel: '演示工具栏',
    toolsLabel: '演示工具',
    keyboardHint: '翻页　N 备注',
    noNotes: '当前页面没有讲师备注。',
    page: '第 {index} 页',
    fullscreenUnsupported: '当前浏览器不支持全屏，请使用浏览器全屏功能',
    fullscreenFailed: '无法切换全屏，请使用浏览器全屏功能',
    presenter: {
      mode: '演讲者',
      title: '演讲者视图',
      exit: '退出',
      currentSlide: '当前页',
      nextSlide: '下一页',
      noNextSlide: '已经是最后一页',
      connected: '副屏已连接',
      connecting: '正在连接副屏…',
      currentTime: '当前时间',
      elapsed: '总用时',
      slideElapsed: '当前页讲述时间',
      keyboardHint: '← → 翻页',
      manualHint: '兼容模式：请将当前窗口移到副屏，再点击全屏。',
    },
    presenterErrors: {
      permission: '未获得多屏窗口管理权限，已回退到普通演示。',
      'no-screen': '未检测到可用的副屏。请将系统显示模式设为“扩展”而不是“复制／镜像”，然后重试。',
      popup: '演讲者窗口未能打开，请检查弹窗权限，已回退到普通演示。',
      fullscreen: '副屏自动全屏失败，已回退到普通演示。',
      sync: '双屏同步初始化失败，已回退到普通演示。',
    },
    shortcuts: {
      next: '下一页',
      previous: '上一页',
      homeEnd: '首页 / 末页',
      notes: '讲师备注',
      overview: '幻灯片总览',
      fullscreen: '进入 / 退出全屏',
      escape: '关闭弹层或退出全屏',
    },
  },
}

const ja: MessageTree = {
  showcase: showcaseMessages.ja,
  decks: {},
  app: {
    subtitle: 'コンポーネント型 HTML プレゼンフレームワーク',
    overview: '一覧',
    notes: 'ノート',
    fullscreen: '全画面',
    exitFullscreen: '全画面を終了',
    help: 'ショートカット',
    language: '言語を切り替える',
    openImage: '画像を拡大',
    closeImage: '画像プレビューを閉じる',
    imagePreview: '画像プレビュー',
    download: '添付ファイルをダウンロード',
    downloadAttachment: '添付ファイル {fileName} をダウンロード',
    attachmentDownloadFailed: '添付ファイルをダウンロードできませんでした。もう一度お試しください。',
    stepReveal: {
      previous: '前のステップ',
      next: '次のステップ',
      status: '{total} ステップ中 {current} ステップ目を表示中',
    },
    previous: '前のスライド',
    next: '次のスライド',
    close: 'ダイアログを閉じる',
    overviewTitle: 'スライド一覧',
    notesTitle: '発表者ノート',
    helpTitle: 'キーボードショートカット',
    navigationLabel: 'スライドナビゲーション',
    stageLabel: 'スライド表示エリア',
    toolbarLabel: 'プレゼンツールバー',
    toolsLabel: 'プレゼンツール',
    keyboardHint: 'ページ送り　N ノート',
    noNotes: 'このスライドには発表者ノートがありません。',
    page: '{index} ページ',
    fullscreenUnsupported: 'このブラウザーは全画面表示に対応していません。ブラウザーの全画面機能をご利用ください',
    fullscreenFailed: '全画面を切り替えられません。ブラウザーの全画面機能をご利用ください',
    presenter: {
      mode: '発表者モード',
      title: '発表者ビュー',
      exit: '終了',
      currentSlide: '現在のスライド',
      nextSlide: '次のスライド',
      noNextSlide: '最後のスライドです',
      connected: '外部ディスプレイ接続中',
      connecting: '外部ディスプレイを接続中…',
      currentTime: '現在時刻',
      elapsed: '合計時間',
      slideElapsed: '現在のスライドの発表時間',
      keyboardHint: '← → で移動',
      manualHint: '互換モード：このウィンドウを外部ディスプレイへ移動してから、全画面をクリックしてください。',
    },
    presenterErrors: {
      permission: '複数ディスプレイのウィンドウ管理権限がないため、通常のプレゼン表示に戻りました。',
      'no-screen': '外部ディスプレイが検出されませんでした。OS の表示モードを「複製／ミラーリング」ではなく「拡張」に設定して、もう一度お試しください。',
      popup: '発表者ウィンドウを開けなかったため、通常のプレゼン表示に戻りました。ポップアップの許可を確認してください。',
      fullscreen: '外部ディスプレイの全画面表示に失敗したため、通常のプレゼン表示に戻りました。',
      sync: 'デュアルスクリーンの同期を初期化できなかったため、通常のプレゼン表示に戻りました。',
    },
    shortcuts: {
      next: '次のスライド',
      previous: '前のスライド',
      homeEnd: '最初 / 最後のスライド',
      notes: '発表者ノート',
      overview: 'スライド一覧',
      fullscreen: '全画面表示の切り替え',
      escape: 'ダイアログを閉じる、または全画面を終了',
    },
  },
}

const en: MessageTree = {
  showcase: showcaseMessages.en,
  decks: {},
  app: {
    subtitle: 'Component-driven HTML presentation framework',
    overview: 'Overview',
    notes: 'Notes',
    fullscreen: 'Fullscreen',
    exitFullscreen: 'Exit fullscreen',
    help: 'Shortcuts',
    language: 'Change language',
    openImage: 'Enlarge image',
    closeImage: 'Close image preview',
    imagePreview: 'Image preview',
    download: 'Download attachment',
    downloadAttachment: 'Download attachment {fileName}',
    attachmentDownloadFailed: 'Unable to download the attachment. Please try again.',
    stepReveal: {
      previous: 'Previous step',
      next: 'Next step',
      status: 'Step {current} of {total} revealed',
    },
    previous: 'Previous slide',
    next: 'Next slide',
    close: 'Close dialog',
    overviewTitle: 'Slide overview',
    notesTitle: 'Speaker notes',
    helpTitle: 'Keyboard shortcuts',
    navigationLabel: 'Slide navigation',
    stageLabel: 'Slide presentation area',
    toolbarLabel: 'Presentation toolbar',
    toolsLabel: 'Presentation tools',
    keyboardHint: 'Navigate　N Notes',
    noNotes: 'This slide has no speaker notes.',
    page: 'Slide {index}',
    fullscreenUnsupported: 'Fullscreen is not supported by this browser. Please use the browser fullscreen command.',
    fullscreenFailed: 'Unable to toggle fullscreen. Please use the browser fullscreen command.',
    presenter: {
      mode: 'Presenter',
      title: 'Presenter view',
      exit: 'Exit',
      currentSlide: 'Current slide',
      nextSlide: 'Next slide',
      noNextSlide: 'This is the last slide',
      connected: 'Audience display connected',
      connecting: 'Connecting audience display…',
      currentTime: 'Current time',
      elapsed: 'Total elapsed',
      slideElapsed: 'Current slide time',
      keyboardHint: '← → to navigate',
      manualHint: 'Compatibility mode: move this window to the secondary display, then select Fullscreen.',
    },
    presenterErrors: {
      permission: 'Multi-screen window management permission was denied. Returned to the standard presentation.',
      'no-screen': 'No secondary display was detected. Set the system display mode to Extend instead of Duplicate or Mirror, then try again.',
      popup: 'The presenter window could not open. Check the popup permission. Returned to the standard presentation.',
      fullscreen: 'Unable to enter fullscreen on the secondary display. Returned to the standard presentation.',
      sync: 'Unable to initialize dual-screen synchronization. Returned to the standard presentation.',
    },
    shortcuts: {
      next: 'Next slide',
      previous: 'Previous slide',
      homeEnd: 'First / last slide',
      notes: 'Speaker notes',
      overview: 'Slide overview',
      fullscreen: 'Enter / exit fullscreen',
      escape: 'Close dialog or exit fullscreen',
    },
  },
}

const messages = reactive<Record<Locale, MessageTree>>({ 'zh-CN': zhCN, ja, en })
const STORAGE_KEY = 'slidecraft-locale'

const initialLocale = (): Locale => {
  if (typeof window === 'undefined') return 'zh-CN'
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (locales.includes(saved as Locale)) return saved as Locale
  } catch {
    // localStorage may be unavailable for local files in restricted browsers.
  }
  return 'zh-CN'
}

const locale = ref<Locale>(initialLocale())

watch(locale, (value) => {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = value
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, value)
    } catch {
      // Language switching still works when persistence is unavailable.
    }
  }
}, { immediate: true })

export const readMessage = (path: string, language: Locale): MessageValue | undefined => {
  const value = path.split('.').reduce<MessageValue | undefined>((node, key) => {
    if (node && typeof node === 'object' && !Array.isArray(node)) {
      return (node as { [key: string]: MessageValue })[key]
    }
    return undefined
  }, messages[language])
  return value
}

export const getDeckDefaultLocale = (deck: DeckDefinition): Locale => deck.defaultLocale ?? 'zh-CN'

export const getDeckLocales = (deck: DeckDefinition): Locale[] => (
  deck.locales ? [...deck.locales] : [getDeckDefaultLocale(deck)]
)

export const getDeckMessageRoot = (deckOrId: DeckDefinition | string): string => (
  `decks.${typeof deckOrId === 'string' ? deckOrId : deckOrId.id}`
)

export function registerDeckMessages(deck: DeckDefinition): void {
  const defaultLocale = getDeckDefaultLocale(deck)
  for (const language of locales) {
    const root = messages[language].decks as MessageTree
    const deckMessages = deck.messages[language] ?? deck.messages[defaultLocale]
    const slides: { [key: string]: MessageValue } = {}
    for (const slide of deck.slides) {
      const content = slide.content[language] ?? slide.content[defaultLocale]
      if (content !== undefined) slides[slide.id] = content as MessageValue
    }
    if (deckMessages === undefined) {
      delete root[deck.id]
      continue
    }
    root[deck.id] = {
      ...(deckMessages as MessageValue as { [key: string]: MessageValue }),
      slides,
    } as MessageValue
  }
}

export function useI18n() {
  const t = (path: string, params: Record<string, string | number> = {}) => {
    const value = readMessage(path, locale.value) ?? readMessage(path, 'zh-CN')
    if (typeof value !== 'string') return path
    return Object.entries(params).reduce(
      (text, [key, replacement]) => text.split(`{${key}}`).join(String(replacement)),
      value,
    )
  }

  const tm = <T>(path: string): T => {
    return (readMessage(path, locale.value) ?? readMessage(path, 'zh-CN')) as T
  }

  const setLocale = (value: Locale) => {
    locale.value = value
  }

  return { locale, locales, t, tm, setLocale }
}
export function useDeckContent(deck: DeckDefinition) {
  const defaultLocale = getDeckDefaultLocale(deck)
  const root = getDeckMessageRoot(deck)

  const resolve = (path: string): MessageValue | undefined => {
    const fullPath = path ? `${root}.${path}` : root
    return readMessage(fullPath, locale.value) ?? readMessage(fullPath, defaultLocale)
  }

  const deckT = (path = 'title', params: Record<string, string | number> = {}): string => {
    const value = resolve(path)
    if (typeof value !== 'string') return ''
    return Object.entries(params).reduce(
      (text, [key, replacement]) => text.split(`{${key}}`).join(String(replacement)),
      value,
    )
  }

  const slideText = (slideOrId: SlideDefinition | string, field: string): string => {
    const id = typeof slideOrId === 'string' ? slideOrId : slideOrId.id
    const value = resolve(`slides.${id}.${field}`)
    return typeof value === 'string' ? value : ''
  }

  return {
    deckT,
    slideTitle: (slideOrId: SlideDefinition | string) => slideText(slideOrId, 'title'),
    slideSection: (slideOrId: SlideDefinition | string) => slideText(slideOrId, 'section'),
    slideDuration: (slideOrId: SlideDefinition | string) => slideText(slideOrId, 'duration'),
    slideNotes: (slideOrId: SlideDefinition | string) => slideText(slideOrId, 'notes'),
  }
}

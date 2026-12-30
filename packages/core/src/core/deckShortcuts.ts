export type DeckShortcutAction =
  | { type: 'next' }
  | { type: 'previous' }
  | { type: 'goTo'; index: number }
  | { type: 'openOverlay'; value: 'overview' | 'notes' | 'help' }
  | { type: 'closeOverlay' }
  | { type: 'fullscreen' }

export interface DeckShortcutInput {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
}

export interface DeckShortcutContext {
  role: 'normal' | 'presenter' | 'audience'
  overlay: 'overview' | 'notes' | 'help' | null
  slideCount?: number
  targetTag?: string
  isContentEditable?: boolean
  insideButton?: boolean
  insideOpenDialog?: boolean
  languageMenuOpen?: boolean
}

const PRESENTER_KEYS = ['ArrowRight', 'PageDown', ' ', 'ArrowLeft', 'PageUp', 'Home', 'End']

export const resolveDeckShortcut = (
  input: DeckShortcutInput,
  context: DeckShortcutContext,
): DeckShortcutAction | null => {
  if (input.ctrlKey || input.metaKey || input.altKey) return null
  if (context.languageMenuOpen) return null
  if (context.role === 'audience') return null

  const tag = context.targetTag?.toUpperCase()
  if (tag && ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return null
  if (context.isContentEditable) return null
  if (!context.overlay && context.insideOpenDialog) return null

  if (context.overlay) {
    if (context.overlay === 'notes' && input.key.toLowerCase() === 'n') return { type: 'closeOverlay' }
    return null
  }

  if (input.key === ' ' && context.insideButton) return null
  if (context.role === 'presenter' && !PRESENTER_KEYS.includes(input.key)) return null

  switch (input.key) {
    case 'ArrowRight':
    case 'PageDown':
    case ' ':
      return { type: 'next' }
    case 'ArrowLeft':
    case 'PageUp':
      return { type: 'previous' }
    case 'Home':
      return { type: 'goTo', index: 0 }
    case 'End':
      return { type: 'goTo', index: Math.max(0, (context.slideCount ?? 1) - 1) }
    case 'F':
    case 'f':
      return { type: 'fullscreen' }
    case 'N':
    case 'n':
      return { type: 'openOverlay', value: 'notes' }
    case 'O':
    case 'o':
      return { type: 'openOverlay', value: 'overview' }
    case '?':
      return { type: 'openOverlay', value: 'help' }
    default:
      return null
  }
}

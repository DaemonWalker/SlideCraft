import { onMounted, onUnmounted } from 'vue'
import { resolveDeckShortcut } from './deckShortcuts.ts'
import type { DeckShortcutAction } from './deckShortcuts.ts'

interface DeckShortcutState {
  role: 'normal' | 'presenter' | 'audience'
  overlay: 'overview' | 'notes' | 'help' | null
  slideCount?: number
}

export interface DeckShortcutHandlers {
  next: () => void
  previous: () => void
  goTo: (index: number) => void
  openOverlay: (value: 'overview' | 'notes' | 'help') => void
  closeOverlay: () => void
  fullscreen: () => void
}

export function useDeckShortcuts(
  getState: () => DeckShortcutState,
  handlers: DeckShortcutHandlers,
) {
  const runAction = (action: DeckShortcutAction) => {
    switch (action.type) {
      case 'next':
        handlers.next()
        break
      case 'previous':
        handlers.previous()
        break
      case 'goTo':
        handlers.goTo(action.index)
        break
      case 'openOverlay':
        handlers.openOverlay(action.value)
        break
      case 'closeOverlay':
        handlers.closeOverlay()
        break
      case 'fullscreen':
        handlers.fullscreen()
        break
    }
  }

  const onKeydown = (event: KeyboardEvent) => {
    const element = event.target instanceof HTMLElement ? event.target : null
    const state = getState()
    const action = resolveDeckShortcut(
      {
        key: event.key,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        altKey: event.altKey,
      },
      {
        ...state,
        targetTag: element?.tagName,
        isContentEditable: element?.isContentEditable ?? false,
        insideButton: Boolean(element?.closest('button')),
        insideOpenDialog: Boolean(element?.closest('dialog[open]')),
        languageMenuOpen: document.querySelector('.language-picker__trigger[aria-expanded="true"]') !== null,
      },
    )
    if (!action) return
    if (action.type !== 'closeOverlay') event.preventDefault()
    runAction(action)
  }

  onMounted(() => document.addEventListener('keydown', onKeydown))
  onUnmounted(() => document.removeEventListener('keydown', onKeydown))
}

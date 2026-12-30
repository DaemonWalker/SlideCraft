import { computed, nextTick, ref, watch } from 'vue'

export type OverlayKind = 'overview' | 'notes' | 'help'
type Overlay = OverlayKind | null

export function useOverlayDialog(options: {
  t: (path: string) => string
  role?: { readonly value: string }
}) {
  const overlay = ref<Overlay>(null)
  const dialog = ref<HTMLDialogElement>()

  const overlayTitle = computed(() => ({
    overview: options.t('app.overviewTitle'),
    notes: options.t('app.notesTitle'),
    help: options.t('app.helpTitle'),
  }[overlay.value ?? 'help']))

  const openOverlay = (value: OverlayKind) => {
    overlay.value = value
  }

  const closeOverlay = () => {
    overlay.value = null
  }

  const onDialogClose = () => {
    overlay.value = null
  }

  const onBackdropClick = (event: MouseEvent) => {
    if (event.target === event.currentTarget) closeOverlay()
  }

  watch(overlay, async () => {
    await nextTick()
    const el = dialog.value
    if (!el) return
    if (overlay.value && !el.open) el.showModal()
    if (!overlay.value && el.open) el.close()
  })

  if (options.role) {
    const roleRef = options.role
    watch(() => roleRef.value, (value) => {
      if (value !== 'normal') closeOverlay()
    })
  }

  return {
    overlay,
    overlayTitle,
    dialog,
    openOverlay,
    closeOverlay,
    onDialogClose,
    onBackdropClick,
  }
}

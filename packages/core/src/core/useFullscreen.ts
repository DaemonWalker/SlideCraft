import { onMounted, onUnmounted, ref } from 'vue'

export function useFullscreen(options: {
  onError?: (kind: 'unsupported' | 'failed') => void
} = {}) {
  const isFullscreen = ref(false)
  let audienceExitHandler: (() => void) | undefined

  const setAudienceExitHandler = (handler: (() => void) | undefined) => {
    audienceExitHandler = handler
  }

  const syncFullscreen = () => {
    const wasFullscreen = isFullscreen.value
    const isNowFullscreen = Boolean(document.fullscreenElement)
    isFullscreen.value = isNowFullscreen

    if (wasFullscreen && !isNowFullscreen) audienceExitHandler?.()
  }

  const exitFullscreen = async () => {
    if (document.fullscreenElement && document.exitFullscreen) {
      await document.exitFullscreen().catch(() => undefined)
    }
  }

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen()
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen()
      } else {
        options.onError?.('unsupported')
      }
    } catch {
      options.onError?.('failed')
    }
  }

  onMounted(() => document.addEventListener('fullscreenchange', syncFullscreen))
  onUnmounted(() => {
    document.removeEventListener('fullscreenchange', syncFullscreen)
    audienceExitHandler = undefined
  })

  return { isFullscreen, toggleFullscreen, exitFullscreen, setAudienceExitHandler }
}

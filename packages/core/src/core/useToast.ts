import { onUnmounted, ref } from 'vue'

export function useToast(durationMs = 1800) {
  const toastMessage = ref('')
  let toastTimer: ReturnType<typeof setTimeout> | undefined

  const showToast = (message: string) => {
    if (toastTimer !== undefined) clearTimeout(toastTimer)
    toastMessage.value = message
    toastTimer = setTimeout(() => {
      toastMessage.value = ''
      toastTimer = undefined
    }, durationMs)
  }

  onUnmounted(() => {
    if (toastTimer !== undefined) clearTimeout(toastTimer)
    toastTimer = undefined
  })

  return { toastMessage, showToast }
}

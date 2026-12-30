import { onUnmounted, ref } from 'vue'

export function useCopyFeedback() {
  const copiedKind = ref('')
  const failedKind = ref('')
  let copyTimer: ReturnType<typeof setTimeout> | undefined

  const copyCurrentLink = () => copyText(window.location.href, 'link')

  const copyText = async (text: string, kind: 'code' | 'link') => {
    if (copyTimer) clearTimeout(copyTimer)
    failedKind.value = ''
    try {
      await navigator.clipboard.writeText(text)
      copiedKind.value = kind
    } catch {
      copiedKind.value = ''
      failedKind.value = kind
    }
    copyTimer = setTimeout(() => {
      copiedKind.value = ''
      failedKind.value = ''
    }, 2000)
  }

  onUnmounted(() => {
    if (copyTimer) clearTimeout(copyTimer)
  })

  return { copiedKind, failedKind, copyCurrentLink, copyText }
}

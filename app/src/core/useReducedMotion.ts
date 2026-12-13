import { onMounted, onUnmounted, ref } from 'vue'

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

const readInitialPreference = () => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia(REDUCED_MOTION_QUERY).matches
}

export function useReducedMotion() {
  const prefersReducedMotion = ref(readInitialPreference())
  let mediaQuery: MediaQueryList | undefined

  const syncPreference = () => {
    prefersReducedMotion.value = Boolean(mediaQuery?.matches)
  }

  onMounted(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY)
    syncPreference()
    mediaQuery.addEventListener('change', syncPreference)
  })

  onUnmounted(() => {
    mediaQuery?.removeEventListener('change', syncPreference)
  })

  return { prefersReducedMotion }
}

import { createSwipeState, reduceSwipe } from './swipe.ts'
import type { SwipeEventType, SwipeState } from './swipe.ts'

export function useSwipeNavigation(handlers: { next: () => void; previous: () => void }) {
  let state: SwipeState = createSwipeState()

  const handleTouch = (type: SwipeEventType, event: TouchEvent) => {
    const result = reduceSwipe(state, {
      type,
      touches: event.touches,
      changedTouches: event.changedTouches,
    })
    state = result.state
    if (result.action === 'next') handlers.next()
    else if (result.action === 'previous') handlers.previous()
  }

  return {
    onTouchStart: (event: TouchEvent) => handleTouch('touchstart', event),
    onTouchEnd: (event: TouchEvent) => handleTouch('touchend', event),
    onTouchCancel: () => {
      state = null
    },
  }
}

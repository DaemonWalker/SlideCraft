export interface SwipePoint {
  identifier: number
  clientX: number
  clientY: number
}

export type SwipeState = { identifier: number; x: number; y: number } | null
export type SwipeAction = 'next' | 'previous' | null
export type SwipeEventType = 'touchstart' | 'touchend' | 'touchcancel'

export interface SwipeEventLike {
  type: SwipeEventType
  touches: ArrayLike<SwipePoint>
  changedTouches: ArrayLike<SwipePoint>
}

export const createSwipeState = (): SwipeState => null

export const reduceSwipe = (
  state: SwipeState,
  event: SwipeEventLike,
): { state: SwipeState; action: SwipeAction } => {
  if (event.type === 'touchstart') {
    if (event.touches.length !== 1) return { state: null, action: null }
    const touch = event.touches[0]
    return {
      state: { identifier: touch.identifier, x: touch.clientX, y: touch.clientY },
      action: null,
    }
  }

  if (event.type === 'touchcancel') return { state: null, action: null }

  if (!state || event.touches.length !== 0) return { state: null, action: null }

  let changed: SwipePoint | undefined
  for (let index = 0; index < event.changedTouches.length; index += 1) {
    const candidate = event.changedTouches[index]
    if (candidate.identifier === state.identifier) {
      changed = candidate
      break
    }
  }
  if (!changed) return { state: null, action: null }

  const deltaX = changed.clientX - state.x
  const deltaY = changed.clientY - state.y
  if (Math.abs(deltaX) > 60 && Math.abs(deltaX) > Math.abs(deltaY) * 1.3) {
    return { state: null, action: deltaX < 0 ? 'next' : 'previous' }
  }
  return { state: null, action: null }
}

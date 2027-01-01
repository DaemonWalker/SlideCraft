export const PRESENTER_HEARTBEAT_INTERVAL_MS = 1500
export const AUDIENCE_HEARTBEAT_INTERVAL_MS = 2000
export const PRESENTER_LIVENESS_INTERVAL_MS = 1000
export const PRESENTER_LIVENESS_GRACE_MS = 9000
export const AUDIENCE_LIVENESS_GRACE_MS = 8000
export const PRESENTER_HANDSHAKE_TIMEOUT_MS = 8000

export interface PresenterSessionTiming {
  presenterHeartbeatIntervalMs: number
  audienceHeartbeatIntervalMs: number
  livenessIntervalMs: number
  presenterLivenessGraceMs: number
  audienceLivenessGraceMs: number
  handshakeTimeoutMs: number
}

export const DEFAULT_PRESENTER_SESSION_TIMING: PresenterSessionTiming = {
  presenterHeartbeatIntervalMs: PRESENTER_HEARTBEAT_INTERVAL_MS,
  audienceHeartbeatIntervalMs: AUDIENCE_HEARTBEAT_INTERVAL_MS,
  livenessIntervalMs: PRESENTER_LIVENESS_INTERVAL_MS,
  presenterLivenessGraceMs: PRESENTER_LIVENESS_GRACE_MS,
  audienceLivenessGraceMs: AUDIENCE_LIVENESS_GRACE_MS,
  handshakeTimeoutMs: PRESENTER_HANDSHAKE_TIMEOUT_MS,
}

export const resolvePresenterSessionTiming = (
  overrides?: Partial<PresenterSessionTiming> | null,
): PresenterSessionTiming => {
  const resolved: PresenterSessionTiming = { ...DEFAULT_PRESENTER_SESSION_TIMING }
  if (!overrides || typeof overrides !== 'object') return resolved
  for (const key of Object.keys(resolved) as Array<keyof PresenterSessionTiming>) {
    const value = overrides[key]
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) resolved[key] = value
  }
  return resolved
}

export type AudienceLivenessReason = 'none' | 'popup-closed' | 'heartbeat-timeout'

export interface AudienceLivenessInput {
  now: number
  lastSeenAt: number
  graceMs?: number
  popupClosed: boolean
  hasConnectedOnce: boolean
}

export const evaluateAudienceLiveness = (input: AudienceLivenessInput): AudienceLivenessReason => {
  if (input.popupClosed) return 'popup-closed'
  if (!input.hasConnectedOnce || input.lastSeenAt <= 0) return 'none'
  const graceMs = input.graceMs ?? PRESENTER_LIVENESS_GRACE_MS
  return input.now - input.lastSeenAt > graceMs ? 'heartbeat-timeout' : 'none'
}

export const shouldEndAudienceOnTick = (input: AudienceLivenessInput): boolean => (
  evaluateAudienceLiveness(input) !== 'none'
)

export const shouldMarkAudienceDisconnected = (input: {
  connected: boolean
  now: number
  lastSeenAt: number
  graceMs?: number
}): boolean => {
  if (!input.connected || input.lastSeenAt <= 0) return false
  const graceMs = input.graceMs ?? AUDIENCE_LIVENESS_GRACE_MS
  return input.now - input.lastSeenAt > graceMs
}

export interface AudienceConnectionSnapshot {
  phase: 'idle' | 'connecting' | 'connected'
  hasConnectedOnce: boolean
  lastPresenterSeenAt: number
}

export type AudienceConnectionEvent =
  | { type: 'start' }
  | { type: 'presenter-message'; messageType: 'presenter-ready' | 'state' | 'heartbeat'; at: number }
  | { type: 'tick'; at: number; popupClosed?: boolean; graceMs?: number }
  | { type: 'reset' }

export interface AudienceConnectionTransition {
  state: AudienceConnectionSnapshot
  replyAudienceReady: boolean
  replyState: boolean
  endSession: boolean
  endReason: AudienceLivenessReason
}

export const createAudienceConnectionState = (): AudienceConnectionSnapshot => ({
  phase: 'idle',
  hasConnectedOnce: false,
  lastPresenterSeenAt: 0,
})

export const transitionAudienceConnection = (
  state: AudienceConnectionSnapshot,
  event: AudienceConnectionEvent,
): AudienceConnectionTransition => {
  if (event.type === 'start') {
    return {
      state: { phase: 'connecting', hasConnectedOnce: false, lastPresenterSeenAt: 0 },
      replyAudienceReady: false,
      replyState: false,
      endSession: false,
      endReason: 'none',
    }
  }

  if (event.type === 'reset') {
    return {
      state: createAudienceConnectionState(),
      replyAudienceReady: false,
      replyState: false,
      endSession: false,
      endReason: 'none',
    }
  }

  if (event.type === 'presenter-message') {
    const isReady = event.messageType === 'presenter-ready'
    const hasConnectedOnce = state.hasConnectedOnce || event.messageType !== 'heartbeat'
    const next: AudienceConnectionSnapshot = {
      phase: hasConnectedOnce ? 'connected' : state.phase,
      hasConnectedOnce,
      lastPresenterSeenAt: event.at,
    }
    return {
      state: next,
      replyAudienceReady: isReady,
      replyState: isReady,
      endSession: false,
      endReason: 'none',
    }
  }

  const reason = state.phase === 'idle'
    ? 'none'
    : evaluateAudienceLiveness({
      now: event.at,
      lastSeenAt: state.lastPresenterSeenAt,
      graceMs: event.graceMs,
      popupClosed: event.popupClosed ?? false,
      hasConnectedOnce: state.hasConnectedOnce,
    })
  return {
    state: reason === 'none'
      ? state
      : { phase: 'idle', hasConnectedOnce: false, lastPresenterSeenAt: 0 },
    replyAudienceReady: false,
    replyState: false,
    endSession: reason !== 'none',
    endReason: reason,
  }
}

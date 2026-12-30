import test from 'node:test'
import assert from 'node:assert/strict'
import {
  AUDIENCE_HEARTBEAT_INTERVAL_MS,
  AUDIENCE_LIVENESS_GRACE_MS,
  PRESENTER_HANDSHAKE_TIMEOUT_MS,
  PRESENTER_HEARTBEAT_INTERVAL_MS,
  PRESENTER_LIVENESS_GRACE_MS,
  createAudienceConnectionState,
  evaluateAudienceLiveness,
  shouldEndAudienceOnTick,
  shouldMarkAudienceDisconnected,
  transitionAudienceConnection,
} from '../src/core/presenterSessionMachine.ts'
import { stripPresenterQueryParams } from '../src/core/presenterProtocol.ts'

test('timing constants keep heartbeat intervals well below grace and handshake timeout', () => {
  assert.ok(PRESENTER_HEARTBEAT_INTERVAL_MS < AUDIENCE_HEARTBEAT_INTERVAL_MS)
  assert.ok(AUDIENCE_HEARTBEAT_INTERVAL_MS * 2 < AUDIENCE_LIVENESS_GRACE_MS)
  assert.ok(AUDIENCE_LIVENESS_GRACE_MS < PRESENTER_LIVENESS_GRACE_MS)
  assert.ok(PRESENTER_HEARTBEAT_INTERVAL_MS * 3 < PRESENTER_LIVENESS_GRACE_MS)
  assert.ok(PRESENTER_HANDSHAKE_TIMEOUT_MS >= 8000)
})

test('evaluateAudienceLiveness tolerates brief heartbeat gaps and expires after grace', () => {
  const base = { lastSeenAt: 1000, graceMs: 9000, popupClosed: false, hasConnectedOnce: true }
  assert.equal(evaluateAudienceLiveness({ ...base, now: 2000 }), 'none')
  assert.equal(evaluateAudienceLiveness({ ...base, now: 10000 }), 'none')
  assert.equal(evaluateAudienceLiveness({ ...base, now: 10001 }), 'heartbeat-timeout')
  assert.equal(shouldEndAudienceOnTick({ ...base, now: 10001 }), true)
  assert.equal(shouldEndAudienceOnTick({ ...base, now: 5000 }), false)

  assert.equal(
    evaluateAudienceLiveness({ ...base, now: 1001, popupClosed: true }),
    'popup-closed',
  )
  assert.equal(
    evaluateAudienceLiveness({ ...base, now: 1000, hasConnectedOnce: false }),
    'none',
  )
  assert.equal(
    evaluateAudienceLiveness({ ...base, now: 100000, lastSeenAt: 0, hasConnectedOnce: true }),
    'none',
  )
})

test('popup closed before handshake ends immediately without grace wait', () => {
  const connecting = transitionAudienceConnection(createAudienceConnectionState(), { type: 'start' })
  const result = transitionAudienceConnection(connecting.state, {
    type: 'tick',
    at: 50,
    popupClosed: true,
  })
  assert.equal(result.endSession, true)
  assert.equal(result.endReason, 'popup-closed')
  assert.equal(result.state.phase, 'idle')
})

test('presenter reload reconnect sequence survives without ending audience session', () => {
  let state = transitionAudienceConnection(createAudienceConnectionState(), { type: 'start' }).state
  const ready = transitionAudienceConnection(state, {
    type: 'presenter-message',
    messageType: 'presenter-ready',
    at: 1000,
  })
  assert.equal(ready.state.phase, 'connected')
  assert.equal(ready.state.hasConnectedOnce, true)
  assert.equal(ready.replyAudienceReady, true)
  assert.equal(ready.replyState, true)
  assert.equal(ready.endSession, false)
  state = ready.state

  const quietWindow = transitionAudienceConnection(state, { type: 'tick', at: 9500, popupClosed: false })
  assert.equal(quietWindow.endSession, false)
  assert.equal(quietWindow.endReason, 'none')
  state = quietWindow.state

  const reconnected = transitionAudienceConnection(state, {
    type: 'presenter-message',
    messageType: 'presenter-ready',
    at: 9800,
  })
  assert.equal(reconnected.endSession, false)
  assert.equal(reconnected.replyAudienceReady, true)
  assert.equal(reconnected.state.lastPresenterSeenAt, 9800)
  state = reconnected.state

  const heartbeat = transitionAudienceConnection(state, {
    type: 'presenter-message',
    messageType: 'heartbeat',
    at: 11300,
  })
  assert.equal(heartbeat.state.lastPresenterSeenAt, 11300)
  assert.equal(heartbeat.replyAudienceReady, false)
  assert.equal(heartbeat.replyState, false)
  state = heartbeat.state

  const synced = transitionAudienceConnection(state, {
    type: 'presenter-message',
    messageType: 'state',
    at: 12000,
  })
  assert.equal(synced.endSession, false)
  assert.equal(synced.state.lastPresenterSeenAt, 12000)

  const later = transitionAudienceConnection(synced.state, { type: 'tick', at: 20000 })
  assert.equal(later.endSession, false)
})

test('audience timeout disconnect closes audience side without treating reloading popup as closed', () => {
  let state = transitionAudienceConnection(createAudienceConnectionState(), { type: 'start' }).state
  state = transitionAudienceConnection(state, {
    type: 'presenter-message',
    messageType: 'presenter-ready',
    at: 1000,
  }).state
  const timedOut = transitionAudienceConnection(state, {
    type: 'tick',
    at: 1000 + PRESENTER_LIVENESS_GRACE_MS + 1,
    popupClosed: false,
  })
  assert.equal(timedOut.endSession, true)
  assert.equal(timedOut.endReason, 'heartbeat-timeout')
  assert.equal(timedOut.state.phase, 'idle')
  assert.equal(timedOut.state.hasConnectedOnce, false)
})

test('presenter audience liveness timeout only clears audienceConnected and heartbeats never ping-pong', () => {
  assert.equal(shouldMarkAudienceDisconnected({
    connected: true,
    now: 5000,
    lastSeenAt: 1000,
    graceMs: AUDIENCE_LIVENESS_GRACE_MS,
  }), false)
  assert.equal(shouldMarkAudienceDisconnected({
    connected: true,
    now: 1000 + AUDIENCE_LIVENESS_GRACE_MS + 1,
    lastSeenAt: 1000,
    graceMs: AUDIENCE_LIVENESS_GRACE_MS,
  }), true)
  assert.equal(shouldMarkAudienceDisconnected({
    connected: false,
    now: 100000,
    lastSeenAt: 1000,
    graceMs: AUDIENCE_LIVENESS_GRACE_MS,
  }), false)
  assert.equal(shouldMarkAudienceDisconnected({
    connected: true,
    now: 100000,
    lastSeenAt: 0,
    graceMs: AUDIENCE_LIVENESS_GRACE_MS,
  }), false)

  const connected = transitionAudienceConnection(createAudienceConnectionState(), {
    type: 'presenter-message',
    messageType: 'presenter-ready',
    at: 1000,
  }).state
  for (let i = 1; i <= 10; i += 1) {
    const beat = transitionAudienceConnection(connected, {
      type: 'presenter-message',
      messageType: 'heartbeat',
      at: 1000 + i * 1500,
    })
    assert.equal(beat.replyAudienceReady, false)
    assert.equal(beat.replyState, false)
    assert.equal(beat.endSession, false)
  }
})

test('explicit presenter exit strips presenter query params and reset restores idle session', () => {
  const stripped = new URL(stripPresenterQueryParams(
    'https://example.com/slides?deck=blueprint&presenter=1&session=s-1&foo=bar#/4',
  ))
  assert.equal(stripped.searchParams.get('presenter'), null)
  assert.equal(stripped.searchParams.get('session'), null)
  assert.equal(stripped.searchParams.get('deck'), 'blueprint')
  assert.equal(stripped.searchParams.get('foo'), 'bar')
  assert.equal(stripped.hash, '#/4')

  let state = transitionAudienceConnection(createAudienceConnectionState(), { type: 'start' }).state
  state = transitionAudienceConnection(state, {
    type: 'presenter-message',
    messageType: 'state',
    at: 500,
  }).state
  const reset = transitionAudienceConnection(state, { type: 'reset' })
  assert.deepEqual(reset.state, { phase: 'idle', hasConnectedOnce: false, lastPresenterSeenAt: 0 })
  assert.equal(reset.endSession, false)
  assert.equal(reset.replyAudienceReady, false)
  assert.equal(reset.replyState, false)

  const afterResetTick = transitionAudienceConnection(reset.state, {
    type: 'tick',
    at: 999999,
    popupClosed: true,
  })
  assert.equal(afterResetTick.endSession, false)
})

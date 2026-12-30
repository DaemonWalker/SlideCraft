import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildPresenterUrlFrom,
  parsePresenterMessage,
  parsePresenterSessionFromUrl,
  stripPresenterQueryParams,
} from '../src/core/presenterProtocol.ts'

test('parsePresenterSessionFromUrl only accepts presenter=1 with non-blank session', () => {
  assert.equal(parsePresenterSessionFromUrl('?presenter=1&session=abc'), 'abc')
  assert.equal(parsePresenterSessionFromUrl('presenter=1&session=abc'), 'abc')
  assert.equal(parsePresenterSessionFromUrl('?deck=blueprint&presenter=1&session=abc'), 'abc')
  assert.equal(parsePresenterSessionFromUrl('?presenter=1'), null)
  assert.equal(parsePresenterSessionFromUrl('?presenter=1&session='), null)
  assert.equal(parsePresenterSessionFromUrl('?presenter=1&session=%20%20'), null)
  assert.equal(parsePresenterSessionFromUrl('?presenter=0&session=abc'), null)
  assert.equal(parsePresenterSessionFromUrl('?session=abc'), null)
  assert.equal(parsePresenterSessionFromUrl(''), null)
})

test('buildPresenterUrlFrom preserves other params and round-trips session and slide hash', () => {
  const built = buildPresenterUrlFrom('https://example.com/slides?deck=blueprint&foo=bar#/1', 'sess-1', 4)
  const url = new URL(built)
  assert.equal(url.searchParams.get('presenter'), '1')
  assert.equal(url.searchParams.get('session'), 'sess-1')
  assert.equal(url.searchParams.get('deck'), 'blueprint')
  assert.equal(url.searchParams.get('foo'), 'bar')
  assert.equal(url.hash, '#/5')
  assert.equal(parsePresenterSessionFromUrl(url.search), 'sess-1')

  const rebuilt = new URL(buildPresenterUrlFrom(built, 'sess-2', 0))
  assert.deepEqual(rebuilt.searchParams.getAll('session'), ['sess-2'])
  assert.equal(rebuilt.hash, '#/1')
})

test('stripPresenterQueryParams removes presenter/session while keeping query and hash', () => {
  const stripped = stripPresenterQueryParams(
    'https://example.com/slides?deck=blueprint&presenter=1&session=abc&foo=bar#/3',
  )
  const url = new URL(stripped)
  assert.equal(url.searchParams.has('presenter'), false)
  assert.equal(url.searchParams.has('session'), false)
  assert.equal(url.searchParams.get('deck'), 'blueprint')
  assert.equal(url.searchParams.get('foo'), 'bar')
  assert.equal(url.hash, '#/3')

  assert.equal(
    stripPresenterQueryParams('/slides?presenter=1&session=abc&deck=blueprint#/2'),
    '/slides?deck=blueprint#/2',
  )
})

test('parsePresenterMessage validates known message types and state payload', () => {
  assert.deepEqual(parsePresenterMessage({ type: 'presenter-ready' }), { type: 'presenter-ready' })
  assert.deepEqual(parsePresenterMessage({ type: 'audience-ready' }), { type: 'audience-ready' })
  assert.deepEqual(parsePresenterMessage({ type: 'exit' }), { type: 'exit' })
  assert.deepEqual(parsePresenterMessage({ type: 'heartbeat' }), { type: 'heartbeat' })
  assert.deepEqual(parsePresenterMessage({ type: 'heartbeat', ts: 123 }), { type: 'heartbeat' })
  assert.deepEqual(
    parsePresenterMessage({ type: 'state', slideIndex: 0, locale: 'zh-CN' }),
    { type: 'state', slideIndex: 0, locale: 'zh-CN' },
  )
  assert.deepEqual(
    parsePresenterMessage({ type: 'state', slideIndex: 12, locale: 'ja' }),
    { type: 'state', slideIndex: 12, locale: 'ja' },
  )
  assert.deepEqual(
    parsePresenterMessage({ type: 'state', slideIndex: 3, locale: 'en' }),
    { type: 'state', slideIndex: 3, locale: 'en' },
  )

  const invalid = [
    null,
    undefined,
    0,
    'exit',
    true,
    {},
    [],
    { type: 'unknown' },
    { type: 'state', slideIndex: -1, locale: 'en' },
    { type: 'state', slideIndex: 1.5, locale: 'en' },
    { type: 'state', slideIndex: Number.NaN, locale: 'en' },
    { type: 'state', slideIndex: '2', locale: 'en' },
    { type: 'state', slideIndex: 2 },
    { type: 'state', slideIndex: 2, locale: 'fr' },
    { type: 'state', slideIndex: 2, locale: '' },
  ]
  for (const value of invalid) {
    assert.equal(parsePresenterMessage(value), null, `should reject ${String(value)}`)
  }
})

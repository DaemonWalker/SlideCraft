import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveDeckShortcut } from '../src/core/deckShortcuts.ts'

const keyInput = (key, mods = {}) => ({
  key,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...mods,
})

const baseContext = (overrides = {}) => ({
  role: 'normal',
  overlay: null,
  slideCount: 10,
  ...overrides,
})

test('navigation, fullscreen, overlay and help shortcuts map as before', () => {
  for (const key of ['ArrowRight', 'PageDown', ' ']) {
    assert.deepEqual(resolveDeckShortcut(keyInput(key), baseContext()), { type: 'next' })
  }
  for (const key of ['ArrowLeft', 'PageUp']) {
    assert.deepEqual(resolveDeckShortcut(keyInput(key), baseContext()), { type: 'previous' })
  }
  assert.deepEqual(resolveDeckShortcut(keyInput('Home'), baseContext()), { type: 'goTo', index: 0 })
  assert.deepEqual(resolveDeckShortcut(keyInput('End'), baseContext()), { type: 'goTo', index: 9 })
  assert.deepEqual(resolveDeckShortcut(keyInput('End'), baseContext({ slideCount: 1 })), { type: 'goTo', index: 0 })
  for (const key of ['f', 'F']) {
    assert.deepEqual(resolveDeckShortcut(keyInput(key), baseContext()), { type: 'fullscreen' })
  }
  for (const key of ['n', 'N']) {
    assert.deepEqual(
      resolveDeckShortcut(keyInput(key), baseContext()),
      { type: 'openOverlay', value: 'notes' },
    )
  }
  for (const key of ['o', 'O']) {
    assert.deepEqual(
      resolveDeckShortcut(keyInput(key), baseContext()),
      { type: 'openOverlay', value: 'overview' },
    )
  }
  assert.deepEqual(
    resolveDeckShortcut({ ...keyInput('?'), shiftKey: true }, baseContext()),
    { type: 'openOverlay', value: 'help' },
  )
  assert.equal(resolveDeckShortcut(keyInput('Escape'), baseContext()), null)
  assert.equal(resolveDeckShortcut(keyInput('a'), baseContext()), null)
})

test('ctrl, meta and alt modified keys are never intercepted', () => {
  for (const mod of ['ctrlKey', 'metaKey', 'altKey']) {
    for (const key of ['f', 'o', 'n', '?', 'ArrowRight', 'ArrowLeft', 'Home', 'End', ' ']) {
      assert.equal(
        resolveDeckShortcut(keyInput(key, { [mod]: true }), baseContext()),
        null,
        `${mod}+${key} should be ignored`,
      )
    }
  }
})

test('open language menu blocks deck shortcuts from penetrating', () => {
  const context = baseContext({ languageMenuOpen: true })
  for (const key of ['ArrowRight', 'ArrowLeft', ' ', 'f', 'n', 'o', '?', 'Home', 'End']) {
    assert.equal(resolveDeckShortcut(keyInput(key), context), null)
  }
  assert.equal(
    resolveDeckShortcut(keyInput('n'), baseContext({ languageMenuOpen: true, overlay: 'notes' })),
    null,
  )
})

test('audience role and editable targets ignore shortcuts', () => {
  assert.equal(resolveDeckShortcut(keyInput('ArrowRight'), baseContext({ role: 'audience' })), null)
  assert.equal(resolveDeckShortcut(keyInput('n'), baseContext({ role: 'audience' })), null)

  for (const tag of ['INPUT', 'TEXTAREA', 'SELECT', 'input']) {
    assert.equal(resolveDeckShortcut(keyInput('ArrowRight'), baseContext({ targetTag: tag })), null)
  }
  assert.equal(
    resolveDeckShortcut(keyInput('ArrowRight'), baseContext({ isContentEditable: true })),
    null,
  )
})

test('open dialogs outside overlay and button Space keep native behavior', () => {
  assert.equal(resolveDeckShortcut(keyInput('ArrowRight'), baseContext({ insideOpenDialog: true })), null)
  assert.deepEqual(
    resolveDeckShortcut(keyInput('n'), baseContext({ overlay: 'notes', insideOpenDialog: true })),
    { type: 'closeOverlay' },
  )
  assert.equal(resolveDeckShortcut(keyInput(' '), baseContext({ insideButton: true })), null)
  assert.deepEqual(
    resolveDeckShortcut(keyInput('ArrowRight'), baseContext({ insideButton: true })),
    { type: 'next' },
  )
})

test('overlay state only allows closing notes with n', () => {
  for (const overlay of ['overview', 'help', 'notes']) {
    for (const key of ['ArrowRight', 'ArrowLeft', ' ', 'Home', 'End', 'f', 'o', '?']) {
      assert.equal(resolveDeckShortcut(keyInput(key), baseContext({ overlay })), null)
    }
  }
  assert.equal(resolveDeckShortcut(keyInput('n'), baseContext({ overlay: 'overview' })), null)
  assert.deepEqual(resolveDeckShortcut(keyInput('n'), baseContext({ overlay: 'notes' })), { type: 'closeOverlay' })
  assert.deepEqual(resolveDeckShortcut(keyInput('N'), baseContext({ overlay: 'notes' })), { type: 'closeOverlay' })
})

test('presenter role only responds to whitelist navigation keys', () => {
  const context = baseContext({ role: 'presenter' })
  assert.deepEqual(resolveDeckShortcut(keyInput('ArrowRight'), context), { type: 'next' })
  assert.deepEqual(resolveDeckShortcut(keyInput('PageUp'), context), { type: 'previous' })
  assert.deepEqual(resolveDeckShortcut(keyInput('End'), context), { type: 'goTo', index: 9 })
  for (const key of ['f', 'n', 'o', '?', 'Escape']) {
    assert.equal(resolveDeckShortcut(keyInput(key), context), null)
  }
  assert.equal(resolveDeckShortcut(keyInput('ArrowRight', { ctrlKey: true }), context), null)
})

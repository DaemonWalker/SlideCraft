export type DeckParamResolution =
  | { kind: 'demo'; value: null }
  | { kind: 'blueprint'; value: 'blueprint' }
  | { kind: 'unknown'; value: string }

export function resolveDeckParam(search: string): DeckParamResolution {
  const value = new URLSearchParams(search).get('deck')
  if (value === null || value === '') return { kind: 'demo', value: null }
  if (value === 'blueprint') return { kind: 'blueprint', value: 'blueprint' }
  return { kind: 'unknown', value }
}

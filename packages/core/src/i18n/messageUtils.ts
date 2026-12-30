const isString = (value: unknown): value is string => typeof value === 'string'

export function interpolateMessage(text: string, params: Record<string, string | number> = {}): string {
  return text.replace(/\{([^{}]+)\}/g, (match, key: string) => (
    Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : match
  ))
}

export function readMessageTree(tree: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((node, key) => {
    if (node !== null && typeof node === 'object' && !Array.isArray(node)) {
      return (node as Record<string, unknown>)[key]
    }
    return undefined
  }, tree)
}

export function findFirst<T>(values: readonly unknown[], guard: (value: unknown) => value is T): T | undefined {
  for (const value of values) {
    if (guard(value)) return value
  }
  return undefined
}

export function resolveStringWithFallback(candidates: readonly unknown[]): string | undefined {
  return findFirst(candidates, isString)
}

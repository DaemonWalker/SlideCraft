export const clampSlideIndex = (index: number, count: number): number => {
  if (!Number.isFinite(count) || count <= 0) return 0
  if (!Number.isFinite(index)) return 0
  return Math.min(Math.max(Math.round(index), 0), count - 1)
}

export const parseSlideHash = (hash: string, count: number): number | null => {
  const match = hash.match(/^#\/(\d+)$/)
  if (!match) return null
  return clampSlideIndex(Number(match[1]) - 1, count)
}

export const formatSlideHash = (index: number): string => `#/${index + 1}`

export const computeProgress = (index: number, count: number): number => {
  if (!Number.isFinite(count) || count <= 0) return 0
  if (!Number.isFinite(index)) return 0
  return ((clampSlideIndex(index, count) + 1) / count) * 100
}

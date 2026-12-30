import type { SlideDensity } from './types'

export interface AutoDensityInput {
  heights: readonly number[]
  rowGap: number
  availableHeight: number
  contentAlign: 'start' | 'center'
  density: SlideDensity
}

export const computeContentHeight = (heights: readonly number[], rowGap: number): number => {
  const safeGap = Number.isFinite(rowGap) ? rowGap : 0
  const sum = heights.reduce((total, height) => (
    total + (Number.isFinite(height) && height > 0 ? height : 0)
  ), 0)
  return sum + safeGap * Math.max(0, heights.length - 1)
}

export const resolveAutoDensity = (input: AutoDensityInput): Exclude<SlideDensity, 'auto'> => {
  if (input.density !== 'auto') return input.density
  if (input.contentAlign === 'start') return 'regular'
  if (!Number.isFinite(input.availableHeight) || input.availableHeight <= 0) return 'regular'
  if (input.heights.length === 0) return 'low'

  const contentHeight = computeContentHeight(input.heights, input.rowGap)
  return contentHeight <= input.availableHeight * 0.78 ? 'low' : 'regular'
}

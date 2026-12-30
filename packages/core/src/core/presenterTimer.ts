export const formatDuration = (milliseconds: number): string => {
  const totalSeconds = Math.max(0, Math.floor(Number.isFinite(milliseconds) ? milliseconds / 1000 : 0))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const pad = (value: number) => String(value).padStart(2, '0')
  return hours > 0
    ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
    : `${pad(minutes)}:${pad(seconds)}`
}

export const advanceSlideTimer = (
  elapsedById: Record<string, number>,
  previousId: string | undefined,
  nextId: string,
  startedAt: number,
  now: number,
): Record<string, number> => {
  const nextElapsed = { ...elapsedById }
  if (previousId !== undefined) {
    nextElapsed[previousId] = (nextElapsed[previousId] ?? 0) + Math.max(0, now - startedAt)
  }
  nextElapsed[nextId] ??= 0
  return nextElapsed
}

export const currentSlideElapsed = (
  elapsedById: Record<string, number>,
  slideId: string,
  slideStartedAt: number,
  now: number,
): number => (elapsedById[slideId] ?? 0) + Math.max(0, now - slideStartedAt)

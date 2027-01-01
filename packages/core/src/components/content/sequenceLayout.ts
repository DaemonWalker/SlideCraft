export const SEQUENCE_START_Y = 128
export const SEQUENCE_BASE_HEIGHT = 164
export const SEQUENCE_MIN_MESSAGE_GAP = 56
export const SEQUENCE_MIN_SELF_SLOT = 72
export const SEQUENCE_DEFAULT_MESSAGE_GAP = 76

export interface SequenceLayoutMessage {
  from: string
  to: string
}

export interface SequenceLayoutOptions {
  messages: readonly SequenceLayoutMessage[]
  participantIds: Iterable<string>
  messageGap?: number
}

export interface SequenceLayoutItem<T extends SequenceLayoutMessage = SequenceLayoutMessage> {
  message: T
  sourceIndex: number
  index: number
  self: boolean
  y: number
  slot: number
  labelY: number
  labelTop: number
  labelBottom: number
}

export interface SequenceLayoutResult<T extends SequenceLayoutMessage = SequenceLayoutMessage> {
  validMessages: T[]
  droppedCount: number
  effectiveGap: number
  height: number
  items: Array<SequenceLayoutItem<T>>
}

export const computeSequenceLayout = <T extends SequenceLayoutMessage>(
  options: { messages: readonly T[]; participantIds: Iterable<string>; messageGap?: number },
): SequenceLayoutResult<T> => {
  const knownIds = options.participantIds instanceof Set ? options.participantIds : new Set(options.participantIds)
  const rawGap = options.messageGap ?? SEQUENCE_DEFAULT_MESSAGE_GAP
  const effectiveGap = Number.isFinite(rawGap) ? Math.max(rawGap, SEQUENCE_MIN_MESSAGE_GAP) : SEQUENCE_DEFAULT_MESSAGE_GAP

  const items: Array<SequenceLayoutItem<T>> = []
  let cursorY = SEQUENCE_START_Y
  let slotSum = 0

  options.messages.forEach((message, sourceIndex) => {
    if (!knownIds.has(message.from) || !knownIds.has(message.to)) return
    const self = message.from === message.to
    const slot = self ? Math.max(effectiveGap, SEQUENCE_MIN_SELF_SLOT) : effectiveGap
    const labelY = self ? cursorY + 22 : cursorY - 11
    items.push({
      message,
      sourceIndex,
      index: items.length,
      self,
      y: cursorY,
      slot,
      labelY,
      labelTop: labelY - 15,
      labelBottom: labelY + 5,
    })
    cursorY += slot
    slotSum += slot
  })

  return {
    validMessages: items.map((item) => item.message),
    droppedCount: options.messages.length - items.length,
    effectiveGap,
    height: SEQUENCE_BASE_HEIGHT + slotSum,
    items,
  }
}

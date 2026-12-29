import {
  isMeasuredSlotFit,
  Refusal,
  SLOT_LINES_LIMIT,
  type SlotDeclaration,
  type SlotFitState,
  type SlotLines,
  type SlotReport,
  type SlotState,
  unmeasuredSlotsRefusalMessage,
} from '@segnavia/format'

export class RequiredSlotsRefusedError extends Refusal {
  readonly slots: readonly { key: string; state: SlotState }[]

  constructor(slots: readonly { key: string; state: SlotState }[]) {
    super(
      'required-slots',
      `Output was refused because slots prevent printing: ${slots.map(({ key, state }) => `"${key}" (${state})`).join(', ')}. Fill required slots; for an overflowed refuse slot, shorten its value or change the slot's overflow.`,
    )
    this.name = 'RequiredSlotsRefusedError'
    this.slots = slots
  }
}

export class UnmeasuredSlotsRefusedError extends Refusal {
  readonly keys: readonly string[]

  constructor(slots: readonly string[]) {
    super('unmeasured-slots', unmeasuredSlotsRefusalMessage(slots))
    this.name = 'UnmeasuredSlotsRefusedError'
    this.keys = slots
  }
}

/** Returns the print/render refusal for required or overflowing declarations. */
export function requiredSlotRefusal(declarations: readonly SlotDeclaration[], report: SlotReport): RequiredSlotsRefusedError | undefined {
  const refused = declarations.flatMap((slot) => {
    const state = report.slots[slot.key]
    const required = slot.required && state !== 'filled' && state !== 'fit' && state !== 'shrunk' && state !== undefined
    const overflow = slot.overflow === 'refuse' && state === 'overflowed'
    return required || overflow ? [{ key: slot.key, state }] : []
  })
  return refused.length === 0 ? undefined : new RequiredSlotsRefusedError(refused)
}

/**
 * Refuses filled refuse-overflow slots that some frame marked but did not report before output. Counts are per key:
 * frames that marked it, against fit reports received, so one frame's report cannot stand in for another's.
 * A slot no frame binds has nothing to measure.
 */
export function unmeasuredSlotRefusal(
  declarations: readonly SlotDeclaration[],
  report: SlotReport,
  marked: ReadonlyMap<string, number>,
  measured: ReadonlyMap<string, number>,
): UnmeasuredSlotsRefusedError | undefined {
  const unmeasured = declarations.flatMap((slot) =>
    slot.overflow === 'refuse' && report.slots[slot.key] !== 'overflowed' && (measured.get(slot.key) ?? 0) < (marked.get(slot.key) ?? 0)
      ? [slot.key]
      : [],
  )
  return unmeasured.length === 0 ? undefined : new UnmeasuredSlotsRefusedError(unmeasured)
}

/**
 * The declared slots' path lines across every page measured, in page order. A
 * page holds its latest measurement only, so measuring it again adds nothing.
 */
export function slotLinesAcrossPages(
  declarations: readonly SlotDeclaration[],
  pages: ReadonlyMap<number, SlotLines>,
): SlotLines | undefined {
  const declared = new Set(declarations.map((slot) => slot.key))
  const ordered = [...pages].sort(([first], [second]) => first - second)
  const found = new Map<string, SlotLines[string]>()
  for (const [, lines] of ordered) {
    for (const [key, entries] of Object.entries(lines)) {
      if (declared.has(key)) found.set(key, [...(found.get(key) ?? []), ...entries].slice(0, SLOT_LINES_LIMIT))
    }
  }
  return found.size === 0 ? undefined : Object.fromEntries(found)
}

/**
 * The fit merge of one preparation: states by rank, and each page's latest path
 * lines. It writes the merged report back and hands it to the host.
 */
export function slotFitMerger(
  declarations: readonly SlotDeclaration[],
  held: { report: SlotReport },
  host: { report?: ((report: SlotReport) => void) | undefined },
): (slots: Record<string, SlotFitState>, lines?: SlotLines, page?: number) => SlotReport {
  const pages = new Map<number, SlotLines>()
  return (slots, lines, page = 0) => {
    const report = mergeSlotFitResults(declarations, held.report, slots)
    pages.set(page, lines ?? {})
    const found = slotLinesAcrossPages(declarations, pages)
    if (found) report.lines = found
    else delete report.lines
    held.report = report
    host.report?.(report)
    return report
  }
}

/** Merges measured fit states into filled declared slots; any other state, and any undeclared key, is left as it was. */
export function mergeSlotFitResults(
  declarations: readonly SlotDeclaration[],
  report: SlotReport,
  slots: Record<string, SlotFitState>,
): SlotReport {
  const declared = new Set(declarations.map((slot) => slot.key))
  const merged = { ...report.slots }
  const rank = { fit: 0, shrunk: 1, overflowed: 2 } as const
  for (const [key, state] of Object.entries(slots)) {
    if (!declared.has(key) || !isMeasuredSlotFit(state)) continue
    const previous = merged[key]
    if (previous === 'filled') merged[key] = state
    else if ((previous === 'fit' || previous === 'shrunk' || previous === 'overflowed') && rank[state] > rank[previous]) merged[key] = state
  }
  return { ...report, slots: merged }
}

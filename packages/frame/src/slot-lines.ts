/**
 * The path lines a frame reports beside its fit states. The function is embedded
 * in the frame by its source text.
 */
import type { SlotLine, SlotLines } from '@segnavia/format'
import { embedFunction } from '@segnavia/html'

/** The hidden copy a composed document keeps of its source; it never gets a layout box in print. */
export const GALLEY_SOURCE_SELECTOR = '[data-segnavia-galley-source]'

/** The one thing asked of a marked element: whether it stands inside another. */
interface MarkedElement {
  closest: (selector: string) => unknown
}

export interface MeasuredSlotLine {
  element: MarkedElement
  key: string
  line: SlotLine
}

/**
 * Groups measured lines by slot key, in document order; none when no line was
 * measured. A composed document keeps its source beside the page copies, so a
 * line in that source never counts.
 */
export function collectSlotLines(measured: readonly MeasuredSlotLine[], marked: Iterable<MarkedElement>): SlotLines | undefined {
  const found = new Map<string, SlotLine[]>()
  for (const element of marked) {
    const each = measured.find((entry) => entry.element === element)
    if (!each || !Number.isFinite(each.line.size) || !Number.isFinite(each.line.length)) continue
    if (element.closest('[data-segnavia-galley-source]')) continue
    found.set(each.key, [...(found.get(each.key) ?? []), each.line])
  }
  return found.size === 0 ? undefined : Object.fromEntries(found)
}

export function embeddedSlotLineFunctions(): string {
  return embedFunction('collectSlotLines', collectSlotLines)
}

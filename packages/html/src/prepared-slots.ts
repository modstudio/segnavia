import type { SlotDeclaration, SlotFitState, SlotLines, SlotReport } from '@segnavia/format'

export interface PreparedSlots {
  declarations: SlotDeclaration[]
  report: SlotReport
  /** For each slot key, how many measurement groups marked it. Derived from frames for a prepared job. */
  marked: ReadonlyMap<string, number>
  /** The measurement marks owned by each frame, in application order. */
  frames: readonly ReadonlyMap<string, number>[]
  apply(html: string, scope?: { recordSlots?: readonly string[] }): string
  /** Merges one page's fit message; `page` is its place in document order. */
  mergeFit(slots: Record<string, SlotFitState>, lines?: SlotLines, page?: number): SlotReport
}

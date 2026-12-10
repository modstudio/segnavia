import type { Measurements, Plan, SideNotes } from '@segnavia/format'
import { resolveMarginSide } from './line-numbers.ts'
import { windowAnchorTop } from './plan-windows.ts'

export interface PlacedSideNote {
  id: string
  top: number
  column: number
  columns: number
  side: 'left' | 'right'
}

export interface PageSideNotes {
  page: number
  notes: PlacedSideNote[]
}

function placePageSideNotes(
  ...args: [
    measurements: Measurements,
    page: Plan['pages'][number],
    pageIndex: number,
    settings: SideNotes,
    result: PageSideNotes[],
  ]
): void {
  const [measurements, page, pageIndex, settings, result] = args
  for (const window of page.windows) {
    const flow = measurements.flows.find((candidate) => candidate.id === window.flow)
    for (const note of flow?.sideNotes ?? []) {
      if (note.top < window.start || note.top >= window.end) continue
      const side = resolveMarginSide(settings.side, page, note.direction)
      result[pageIndex]?.notes.push({
        id: note.id,
        top: windowAnchorTop(window, note.top),
        column: window.column,
        columns: window.columns,
        side,
      })
    }
  }
}

export function placeSideNotes(measurements: Measurements, plan: Plan, settings: SideNotes): readonly PageSideNotes[] {
  const result: PageSideNotes[] = plan.pages.map((_page, page) => ({ page, notes: [] }))
  for (const [pageIndex, page] of plan.pages.entries()) placePageSideNotes(measurements, page, pageIndex, settings, result)
  return result
}

export function stackDownward(items: readonly { top: number; height: number }[], gap = 0): number[] {
  let bottom = Number.NEGATIVE_INFINITY
  return items.map((item) => {
    const top = Math.max(item.top, bottom + gap)
    bottom = top + item.height
    return top
  })
}

export function placeSideNotesScript(): string {
  const placeAlias = placeSideNotes.name === 'placeSideNotes' ? '' : `var placeSideNotes=${placeSideNotes.name};`
  const stackAlias = stackDownward.name === 'stackDownward' ? '' : `var stackDownward=${stackDownward.name};`
  return `${windowAnchorTop.toString()}\n${resolveMarginSide.toString()}\n${placePageSideNotes.toString()}\n` +
    `${placeSideNotes.toString()}\n${stackDownward.toString()}\n` +
    `${placeAlias}${stackAlias}`
}

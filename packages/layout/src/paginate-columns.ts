import { lineExtent } from './paginate-extent.ts'
import type { PaginateBlock, PaginateUnit, PaginateWindow } from './paginate-types.ts'

export interface ColumnState {
  windows: PaginateWindow[]
  cursorBottom: number | undefined
  cursorGalley: number | undefined
  lowest: number
  headerRepeat: number
  lead: number
}

function columnCount(block: PaginateBlock): number {
  return block.columns ?? 1
}

function columnHeader(placed: PaginateUnit[]): number {
  const first = placed[0]
  return !first || first.index === 0 ? 0 : (first.headerHeight ?? 0)
}

function columnSizes(count: number, columns: number): number[] {
  const base = Math.floor(count / columns)
  const extra = count % columns
  return Array.from({ length: columns }, (_, index) => base + (index < extra ? 1 : 0))
}

function columnLineHeight(unit: PaginateUnit): number {
  const extent = lineExtent(unit)
  return extent.end - extent.start
}

function openingLead(unit: PaginateUnit, textHeight: number, headerRepeat: number): number {
  if (unit.previousEdge !== undefined) return 0
  const extent = lineExtent(unit)
  const lead = Math.max(0, extent.start)
  return Math.min(lead, Math.max(0, textHeight - headerRepeat - (extent.end - extent.start)))
}

function columnEdgeStart(unit: PaginateUnit, lead: number): number {
  return unit.previousEdge ?? lineExtent(unit).start - lead
}

function columnEdgeEnd(unit: PaginateUnit): number {
  return unit.nextEdge ?? lineExtent(unit).end
}

function columnBeginY(state: ColumnState, placed: PaginateUnit[], index: number): number {
  const unit = placed[index]
  if (!unit || state.cursorBottom === undefined || state.cursorGalley === undefined) return state.lead
  return state.cursorBottom + (lineExtent(unit).start - state.cursorGalley)
}

function columnStack(placed: PaginateUnit[], from: number, to: number, startY: number): { tallest: number; lastBottom: number } {
  let y = startY
  let tallest = startY
  let lastBottom = startY
  for (let index = from; index < to; index += 1) {
    const unit = placed[index]
    const previous = index > from ? placed[index - 1] : undefined
    if (!unit) break
    if (previous) y += columnLineHeight(previous) + (lineExtent(unit).start - lineExtent(previous).end)
    lastBottom = y + columnLineHeight(unit)
    if (lastBottom > tallest) tallest = lastBottom
  }
  return { tallest, lastBottom }
}

function emitColumn(
  state: ColumnState,
  placed: PaginateUnit[],
  range: { from: number; to: number; startY: number; column: number; columns: number },
): void {
  const { from, to, startY, column, columns } = range
  const first = placed[from]
  const last = placed[to - 1]
  if (!first || !last) return
  const start = columnEdgeStart(first, state.lead)
  state.windows.push({
    flow: first.flowId,
    start,
    end: columnEdgeEnd(last),
    top: startY - (lineExtent(first).start - start) + state.headerRepeat,
    column,
    columns,
  })
}

function finishColumnRun(state: ColumnState, placed: PaginateUnit[], bottom: number, to: number): void {
  state.cursorBottom = bottom
  const last = placed[to - 1]
  if (last) state.cursorGalley = lineExtent(last).end
  if (bottom > state.lowest) state.lowest = bottom
}

function layoutColumnRun(state: ColumnState, placed: PaginateUnit[], range: { from: number; to: number; columns: number }): void {
  const { from, to, columns } = range
  const startY = columnBeginY(state, placed, from)
  if (columns <= 1) {
    const laid = columnStack(placed, from, to, startY)
    emitColumn(state, placed, { from, to, startY, column: 0, columns: 1 })
    finishColumnRun(state, placed, laid.lastBottom, to)
    return
  }
  const parts = columnSizes(to - from, columns)
  let offset = 0
  let tallest = startY
  for (let column = 0; column < columns; column += 1) {
    const size = parts[column] ?? 0
    const start = from + offset
    const end = start + size
    offset += size
    if (size === 0) continue
    const laid = columnStack(placed, start, end, startY)
    emitColumn(state, placed, { from: start, to: end, startY, column, columns })
    if (laid.tallest > tallest) tallest = laid.tallest
  }
  finishColumnRun(state, placed, tallest, to)
}

export function paginateColumns(
  placed: PaginateUnit[],
  textHeight: number,
): { windows: PaginateWindow[]; height: number; headerRepeat: number } {
  const headerRepeat = columnHeader(placed)
  const state: ColumnState = {
    windows: [],
    cursorBottom: undefined,
    cursorGalley: undefined,
    lowest: 0,
    headerRepeat,
    lead: placed[0] ? openingLead(placed[0], textHeight, headerRepeat) : 0,
  }
  let index = 0
  while (index < placed.length) {
    const unit = placed[index]
    if (!unit) break
    const columns = columnCount(unit.block)
    let end = index + 1
    while (end < placed.length) {
      const next = placed[end]
      if (!next || columnCount(next.block) !== columns) break
      end += 1
    }
    layoutColumnRun(state, placed, { from: index, to: end, columns })
    index = end
  }
  return { windows: state.windows, height: state.headerRepeat + state.lowest, headerRepeat: state.headerRepeat }
}

export const PAGINATE_COLUMN_FUNCTIONS = [
  columnCount,
  columnHeader,
  columnSizes,
  columnLineHeight,
  openingLead,
  columnEdgeStart,
  columnEdgeEnd,
  columnBeginY,
  columnStack,
  emitColumn,
  finishColumnRun,
  layoutColumnRun,
]

import { BALANCE_COLUMN_FUNCTIONS, balanceColumns, columnContentExtent } from './balance-columns.ts'
import { lineExtent } from './paginate-extent.ts'
import type { PaginateBlock, PaginateUnit, PaginateWindow } from './paginate-types.ts'

export interface ColumnState {
  windows: PaginateWindow[]
  cursorBottom: number | undefined
  cursorGalley: number | undefined
  lowest: number
  headerRepeat: number
  spaceBefore: number
}

export interface ColumnRunKey {
  columns: number
  block: PaginateBlock | undefined
  runIndex: number | undefined
}

function columnRun(unit: PaginateUnit): ColumnRunKey {
  const runIndex = unit.block.columnRuns?.findIndex((candidate) => candidate.start <= unit.index && unit.index < candidate.end) ?? -1
  const run = unit.block.columnRuns?.[runIndex]
  return {
    columns: run?.columns ?? unit.block.columns ?? 1,
    block: run || unit.block.sharedColumnStart !== undefined || unit.block.sharedColumnEnd !== undefined ? unit.block : undefined,
    runIndex: run ? runIndex : undefined,
  }
}

function sameColumnRun(left: ColumnRunKey, right: ColumnRunKey): boolean {
  return left.columns === right.columns && left.block === right.block && left.runIndex === right.runIndex
}

function columnHeader(placed: PaginateUnit[]): number {
  const first = placed[0]
  return !first || first.index === 0 ? 0 : (first.headerHeight ?? 0)
}

function columnLineHeight(unit: PaginateUnit): number {
  const extent = columnContentExtent(unit)
  return extent.end - extent.start
}

export function spaceBeforeFirstLine(unit: PaginateUnit | undefined, spaceBefore: number): number {
  if (!unit) return 0
  return unit.previousEdge === undefined ? spaceBefore : 0
}

function columnEdgeStart(unit: PaginateUnit, spaceBefore: number): number {
  return (unit.previousEdge ?? lineExtent(unit).start) - spaceBeforeFirstLine(unit, spaceBefore)
}

function columnEdgeEnd(unit: PaginateUnit): number {
  return unit.nextEdge ?? lineExtent(unit).end
}

function columnBeginY(state: ColumnState, placed: PaginateUnit[], index: number): number {
  const unit = placed[index]
  if (!unit || state.cursorBottom === undefined || state.cursorGalley === undefined) return state.spaceBefore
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
    if (previous) y += columnLineHeight(previous) + (columnContentExtent(unit).start - columnContentExtent(previous).end)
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
  const start = columnEdgeStart(first, state.spaceBefore)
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

function layoutColumnRun(
  state: ColumnState,
  placed: PaginateUnit[],
  range: { from: number; to: number; columns: number; availableHeight?: number | undefined },
): void {
  const { from, to, columns, availableHeight } = range
  const startY = columnBeginY(state, placed, from)
  if (columns <= 1) {
    const laid = columnStack(placed, from, to, startY)
    emitColumn(state, placed, { from, to, startY, column: 0, columns: 1 })
    finishColumnRun(state, placed, laid.lastBottom, to)
    return
  }
  const first = placed[from]
  const last = placed[to - 1]
  if (!first || !last) return
  const opening = columnContentExtent(first).start - lineExtent(first).start
  const closing = lineExtent(last).end - columnContentExtent(last).end
  const parts = balanceColumns(placed.slice(from, to), columns, availableHeight)
  const contentY = startY + opening
  let tallest = contentY
  for (const [column, part] of parts.entries()) {
    const start = from + part.from
    const end = from + part.to
    const laid = columnStack(placed, start, end, contentY)
    emitColumn(state, placed, { from: start, to: end, startY: column === 0 ? startY : contentY, column, columns })
    if (laid.tallest > tallest) tallest = laid.tallest
  }
  finishColumnRun(state, placed, tallest + closing, to)
}

export function paginateColumns(
  placed: PaginateUnit[],
  spaceBefore: number,
  availableHeight?: number,
): { windows: PaginateWindow[]; height: number; headerRepeat: number } {
  const headerRepeat = columnHeader(placed)
  const state: ColumnState = {
    windows: [],
    cursorBottom: undefined,
    cursorGalley: undefined,
    lowest: 0,
    headerRepeat,
    spaceBefore: spaceBeforeFirstLine(placed[0], spaceBefore),
  }
  let index = 0
  while (index < placed.length) {
    const unit = placed[index]
    if (!unit) break
    const key = columnRun(unit)
    let end = index + 1
    while (end < placed.length) {
      const next = placed[end]
      if (!next || !sameColumnRun(key, columnRun(next))) break
      end += 1
    }
    layoutColumnRun(state, placed, { from: index, to: end, columns: key.columns, availableHeight })
    index = end
  }
  return { windows: state.windows, height: state.headerRepeat + state.lowest, headerRepeat: state.headerRepeat }
}

export const PAGINATE_COLUMN_FUNCTIONS = [
  ...BALANCE_COLUMN_FUNCTIONS,
  columnRun,
  sameColumnRun,
  columnHeader,
  columnLineHeight,
  spaceBeforeFirstLine,
  columnEdgeStart,
  columnEdgeEnd,
  columnBeginY,
  columnStack,
  emitColumn,
  finishColumnRun,
  layoutColumnRun,
]

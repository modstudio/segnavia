import { lineExtent } from './paginate-extent.ts'
import type { PaginateUnit } from './paginate-types.ts'

export interface BalancedColumn {
  from: number
  to: number
}

function measuredRunHeight(block: PaginateUnit['block'], start: number, end: number): number {
  const first = block.lines[start]
  const last = block.lines[end - 1]
  return first && last ? lineExtent(last).end - lineExtent(first).start : 0
}

function breakAllowed(placed: PaginateUnit[], index: number, availableHeight: number | undefined): boolean {
  const previous = placed[index - 1]
  const next = placed[index]
  if (!previous || previous.block !== next?.block) return true
  const keeps = previous.block.keepRuns?.filter((run) => run.start < next.index && next.index < run.end) ?? []
  return keeps.every((keep) => availableHeight !== undefined && measuredRunHeight(previous.block, keep.start, keep.end) > availableHeight)
}

// A run's opening and closing space belongs to the row, outside the height
// of any one column. The original extents still delimit the galley windows.
export function columnContentExtent(unit: PaginateUnit): { start: number; end: number } {
  const extent = lineExtent(unit)
  const run = unit.block.columnRuns?.find((range) => range.start <= unit.index && unit.index < range.end)
  const edges = run ?? unit.block
  const first = unit.index === (run?.start ?? 0)
  const last = unit.index === (run?.end ?? unit.block.lines.length) - 1
  return {
    start: extent.start + (first ? (edges.sharedColumnStart ?? 0) : 0),
    end: extent.end - (last ? (edges.sharedColumnEnd ?? 0) : 0),
  }
}

function segmentHeight(placed: PaginateUnit[], from: number, to: number): number {
  const first = placed[from]
  const last = placed[to - 1]
  return first && last ? columnContentExtent(last).end - columnContentExtent(first).start : 0
}

export interface Partition {
  height: number
  ranges: BalancedColumn[]
}

function betterPartition(candidate: Partition, current: Partition | undefined): boolean {
  if (!current || candidate.height < current.height) return true
  if (candidate.height > current.height) return false
  for (let index = 0; index < candidate.ranges.length; index += 1) {
    const candidateEnd = candidate.ranges[index]?.to ?? 0
    const currentEnd = current.ranges[index]?.to ?? 0
    if (candidateEnd !== currentEnd) return candidateEnd > currentEnd
  }
  return false
}

export function balanceColumns(placed: PaginateUnit[], columns: number, availableHeight?: number): BalancedColumn[] {
  if (placed.length === 0) return []
  const boundaries = Array.from(
    { length: placed.length + 1 },
    (_, index) => index === 0 || index === placed.length || breakAllowed(placed, index, availableHeight),
  )
  const parts = Math.min(columns, boundaries.filter(Boolean).length - 1)
  const memo = new Map<string, Partition>()
  function partition(from: number, remaining: number): Partition {
    if (remaining === 1) return { height: segmentHeight(placed, from, placed.length), ranges: [{ from, to: placed.length }] }
    const key = `${String(from)}:${String(remaining)}`
    const cached = memo.get(key)
    if (cached) return cached
    const best = partitionAtFirstBreak(from, remaining, from + 1)
    memo.set(key, best)
    return best
  }
  function partitionAtFirstBreak(from: number, remaining: number, firstTo: number): Partition {
    const availableBreaks = boundaries.slice(firstTo + 1).filter(Boolean).length
    if (!boundaries[firstTo] || availableBreaks < remaining - 1) return partitionAtFirstBreak(from, remaining, firstTo + 1)
    const firstTail = partition(firstTo, remaining - 1)
    let best: Partition = {
      height: Math.max(segmentHeight(placed, from, firstTo), firstTail.height),
      ranges: [{ from, to: firstTo }, ...firstTail.ranges],
    }
    for (let to = firstTo + 1; to < placed.length; to += 1) {
      if (!boundaries[to]) continue
      const laterBreaks = boundaries.slice(to + 1).filter(Boolean).length
      if (laterBreaks < remaining - 1) continue
      const tail = partition(to, remaining - 1)
      const height = Math.max(segmentHeight(placed, from, to), tail.height)
      const candidate = { height, ranges: [{ from, to }, ...tail.ranges] }
      if (betterPartition(candidate, best)) best = candidate
    }
    return best
  }
  return partition(0, parts).ranges
}

export const BALANCE_COLUMN_FUNCTIONS = [
  measuredRunHeight,
  breakAllowed,
  columnContentExtent,
  segmentHeight,
  betterPartition,
  balanceColumns,
]

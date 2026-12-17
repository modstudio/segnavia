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
  const keep = previous.block.keepRuns?.find((run) => run.start < next.index && next.index < run.end)
  if (!keep) return true
  return availableHeight !== undefined && measuredRunHeight(previous.block, keep.start, keep.end) > availableHeight
}

function segmentHeight(placed: PaginateUnit[], from: number, to: number): number {
  const first = placed[from]
  const last = placed[to - 1]
  return first && last ? lineExtent(last).end - lineExtent(first).start : 0
}

interface Partition {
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
  const memo = new Map<string, Partition | undefined>()
  const partition = (from: number, remaining: number): Partition | undefined => {
    if (remaining === 1) return { height: segmentHeight(placed, from, placed.length), ranges: [{ from, to: placed.length }] }
    const key = `${String(from)}:${String(remaining)}`
    if (memo.has(key)) return memo.get(key)
    let best: Partition | undefined
    for (let to = from + 1; to < placed.length; to += 1) {
      if (!boundaries[to]) continue
      const availableBreaks = boundaries.slice(to + 1).filter(Boolean).length
      if (availableBreaks < remaining - 1) continue
      const tail = partition(to, remaining - 1)
      if (!tail) continue
      const height = Math.max(segmentHeight(placed, from, to), tail.height)
      const candidate = { height, ranges: [{ from, to }, ...tail.ranges] }
      if (betterPartition(candidate, best)) best = candidate
    }
    memo.set(key, best)
    return best
  }
  return partition(0, parts)?.ranges ?? [{ from: 0, to: placed.length }]
}

export const BALANCE_COLUMN_FUNCTIONS = [measuredRunHeight, breakAllowed, segmentHeight, betterPartition, balanceColumns]

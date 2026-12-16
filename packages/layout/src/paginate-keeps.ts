import { paginateColumns } from './paginate-columns.ts'
import { lineExtent } from './paginate-extent.ts'
import { measuredExtentFits } from './paginate-measure.ts'
import type { PaginateBlock, PaginateUnit } from './paginate-types.ts'

export interface KeepContext {
  allowEmpty: boolean | undefined
  textHeight: number
}

function sameBlock(left: PaginateBlock, right: PaginateBlock): boolean {
  return left.position.chapter === right.position.chapter && left.position.block === right.position.block
}

function countOf(held: PaginateUnit[], block: PaginateBlock): number {
  return held.filter((unit) => sameBlock(unit.block, block)).length
}

function dropBlock(held: PaginateUnit[], block: PaginateBlock): PaginateUnit[] {
  return held.filter((unit) => !sameBlock(unit.block, block))
}

function kept(context: KeepContext, dropped: PaginateUnit[]): PaginateUnit[] | undefined {
  return dropped.length > 0 || context.allowEmpty ? dropped : undefined
}

function layoutHeight(block: PaginateBlock, textHeight: number): number {
  const units: PaginateUnit[] = block.lines.map((line, index) => ({ flowId: '', block, index, ...line, refs: [] }))
  const first = units[0]
  if (first) first.previousEdge = lineExtent(first).start
  return paginateColumns(units, textHeight).height
}

function fittingRun(context: KeepContext, block: PaginateBlock, index: number): { start: number; end: number } | undefined {
  return block.keepRuns
    ?.filter(
      (run) =>
        run.start <= index &&
        index < run.end &&
        measuredExtentFits(
          layoutHeight({ ...block, lines: block.lines.slice(run.start, run.end) }, context.textHeight),
          context.textHeight,
        ),
    )
    .sort((left, right) => right.end - right.start - (left.end - left.start))[0]
}

function rewindTogether(context: KeepContext, held: PaginateUnit[], last: PaginateUnit): PaginateUnit[] | undefined {
  const blockFits = measuredExtentFits(layoutHeight(last.block, context.textHeight), context.textHeight)
  if (!last.block.keepTogether || !blockFits || countOf(held, last.block) >= last.block.lines.length) return undefined
  return kept(context, dropBlock(held, last.block))
}

function rewindOrphans(context: KeepContext, held: PaginateUnit[], last: PaginateUnit): PaginateUnit[] | undefined {
  const block = last.block
  if (block.orphans === undefined) return undefined
  const heldCount = countOf(held, block)
  const starts = held.some((unit) => sameBlock(unit.block, block) && unit.index === 0)
  if (!starts || heldCount >= block.lines.length || heldCount >= block.orphans) return undefined
  return kept(context, dropBlock(held, block))
}

function rewindWidows(context: KeepContext, held: PaginateUnit[], last: PaginateUnit): PaginateUnit[] | undefined {
  const block = last.block
  if (block.widows === undefined) return undefined
  const remaining = block.lines.length - last.index - 1
  if (remaining <= 0 || remaining >= block.widows) return undefined
  const need = block.widows - remaining
  return kept(context, countOf(held, block) - need <= 0 ? dropBlock(held, block) : held.slice(0, held.length - need))
}

function rewindRun(context: KeepContext, held: PaginateUnit[], last: PaginateUnit): PaginateUnit[] | undefined {
  const run = fittingRun(context, last.block, last.index)
  if (!run) return undefined
  const inRun = (unit: PaginateUnit): boolean => sameBlock(unit.block, last.block) && unit.index >= run.start && unit.index < run.end
  if (held.filter(inRun).length >= run.end - run.start) return undefined
  return kept(
    context,
    held.filter((unit) => !inRun(unit)),
  )
}

function rewindHeading(
  context: KeepContext,
  held: PaginateUnit[],
  last: PaginateUnit,
  following: PaginateUnit | undefined,
): PaginateUnit[] | undefined {
  const other = following !== undefined && !sameBlock(following.block, last.block)
  if (!last.block.keepWithNext || !other) return undefined
  if (last.block.keepWithNextFrom !== undefined) {
    if (last.index !== last.block.lines.length - 1) return undefined
    const keepWithNextFrom = last.block.keepWithNextFrom
    return kept(
      context,
      held.filter((unit) => !sameBlock(unit.block, last.block) || unit.index < keepWithNextFrom),
    )
  }
  if (countOf(held, last.block) !== last.block.lines.length) return undefined
  return kept(context, dropBlock(held, last.block))
}

export function paginateKeeps(
  placed: PaginateUnit[],
  next: PaginateUnit | undefined,
  textHeight: number,
  allowEmpty?: boolean,
): PaginateUnit[] {
  const context = { allowEmpty, textHeight }
  let result = placed
  for (let pass = 0; pass < 8; pass += 1) {
    const last = result.at(-1)
    if (!last) return result
    const following = placed[result.length] ?? next
    const nextResult =
      rewindTogether(context, result, last) ??
      rewindRun(context, result, last) ??
      rewindOrphans(context, result, last) ??
      rewindWidows(context, result, last) ??
      rewindHeading(context, result, last, following)
    if (!nextResult) return result
    result = nextResult
  }
  return result
}

export const PAGINATE_KEEP_FUNCTIONS = [
  sameBlock,
  countOf,
  dropBlock,
  kept,
  layoutHeight,
  fittingRun,
  rewindTogether,
  rewindOrphans,
  rewindWidows,
  rewindRun,
  rewindHeading,
]

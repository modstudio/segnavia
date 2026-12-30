// An empty paragraph typed for vertical space is space between the blocks around it.

export type SpacedBlock =
  | { kind: 'content' }
  | { kind: 'table' }
  /** `height` is in points; `fixed` marks an empty paragraph that does something besides taking space. */
  | { kind: 'empty'; height: number; fixed: boolean }

export interface MovedSpace {
  /** The points the dropped paragraphs took. */
  height: number
  /** The index of the paragraph before them, where the story has one. */
  after: number | undefined
}

export interface EmptyParagraphPlan {
  dropped: Set<number>
  kept: number[]
  /** The space to add before a block, by block index. */
  moved: Map<number, MovedSpace>
}

const droppable = (block: SpacedBlock) => block.kind === 'empty' && !block.fixed

interface Run {
  indexes: number[]
  height: number
}

// A run is dropped whole, and only where a block with content follows it and no table precedes it:
// a table states no space after that the gap could be summed from.
function closeRun(plan: EmptyParagraphPlan, blocks: readonly SpacedBlock[], run: Run, next: number): void {
  const first = run.indexes[0]
  if (first === undefined) return
  if (blocks[next]?.kind !== 'content' || blocks[first - 1]?.kind === 'table') {
    plan.kept.push(...run.indexes)
    return
  }
  for (const index of run.indexes) plan.dropped.add(index)
  plan.moved.set(next, { height: run.height, after: first > 0 ? first - 1 : undefined })
}

export function planEmptyParagraphs(blocks: readonly SpacedBlock[]): EmptyParagraphPlan {
  const plan: EmptyParagraphPlan = { dropped: new Set(), kept: [], moved: new Map() }
  let run: Run = { indexes: [], height: 0 }
  for (const [index, block] of blocks.entries()) {
    if (block.kind === 'empty' && droppable(block)) {
      run.indexes.push(index)
      run.height += block.height
      continue
    }
    if (block.kind === 'empty') plan.kept.push(index)
    closeRun(plan, blocks, run, index)
    run = { indexes: [], height: 0 }
  }
  // Nothing follows the last run, so it stays.
  plan.kept.push(...run.indexes)
  return plan
}

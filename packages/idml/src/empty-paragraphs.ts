// An empty paragraph typed for vertical space is space before the block after it.

export type SpacedBlock =
  | { kind: 'content' }
  | { kind: 'table' }
  /** `height` is in points; `fixed` marks an empty paragraph that does something besides taking space. */
  | { kind: 'empty'; height: number; fixed: boolean }

export interface EmptyParagraphPlan {
  dropped: Set<number>
  kept: number[]
  /** Points to add to a block's space before, by block index. */
  added: Map<number, number>
}

export function planEmptyParagraphs(blocks: readonly SpacedBlock[]): EmptyParagraphPlan {
  const plan: EmptyParagraphPlan = { dropped: new Set(), kept: [], added: new Map() }
  let target: number | undefined
  for (let index = blocks.length - 1; index >= 0; index--) {
    const block = blocks[index]
    if (!block) continue
    if (block.kind !== 'empty' || block.fixed) {
      target = block.kind === 'table' ? undefined : index
      if (block.kind === 'empty') plan.kept.push(index)
    } else if (target === undefined) plan.kept.push(index)
    else {
      plan.dropped.add(index)
      plan.added.set(target, (plan.added.get(target) ?? 0) + block.height)
    }
  }
  plan.kept.reverse()
  return plan
}

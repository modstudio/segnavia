import type { PaginateLine, PaginateMark } from '@segnavia/format'

interface MarkElement extends Element {
  getClientRects(): DOMRectList
}

export function markDepth(mark: Element, block: Element): number {
  let depth = 0
  let current: Element | null = mark
  while (current && current !== block) {
    depth += 1
    current = current.parentElement
  }
  return depth
}

export function markLineIndexes(mark: MarkElement, lines: readonly PaginateLine[], origin: number): number[] {
  const boxes = Array.from(mark.getClientRects(), (box) => ({ top: box.top - origin, bottom: box.bottom - origin }))
  return lines.flatMap((line, index) =>
    boxes.some((box) => box.bottom > line.top + 0.5 && box.top < line.bottom - 0.5) ? [index] : [],
  )
}

export function measureMarks(block: Element, lines: readonly PaginateLine[], origin: number): PaginateMark[] {
  const nodes: Element[] = []
  if (block.hasAttribute('data-segnavia-id')) nodes.push(block)
  nodes.push(...block.querySelectorAll('[data-segnavia-id]'))
  const measured = new Map<string, PaginateMark>()
  for (const node of nodes) {
    const id = node.getAttribute('data-segnavia-id')
    if (id === null) continue
    const indexes = markLineIndexes(node, lines, origin)
    const first = indexes[0]
    const last = indexes.at(-1)
    if (first === undefined || last === undefined) continue
    const depth = markDepth(node, block)
    const held = measured.get(id)
    if (held) {
      held.first = Math.min(held.first, first)
      held.last = Math.max(held.last, last)
      held.depth = Math.max(held.depth, depth)
    } else {
      measured.set(id, { id, first, last, depth })
    }
  }
  return [...measured.values()]
}

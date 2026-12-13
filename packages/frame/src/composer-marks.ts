import type { PaginateBlock, PaginateLine, PaginateMark } from '@segnavia/format'
import { embedFunction } from '@segnavia/html'

export interface MarkElement {
  readonly parentElement: MarkElement | null
  hasAttribute(name: string): boolean
  getAttribute(name: string): string | null
  getClientRects(): Iterable<{ readonly top: number; readonly bottom: number }>
  querySelectorAll(selector: string): Iterable<MarkElement>
}

export function markDepth(mark: MarkElement, block: MarkElement): number {
  let depth = 0
  let current: MarkElement | null = mark
  while (current && current !== block) {
    depth += 1
    current = current.parentElement
  }
  return depth
}

export function markLineIndexes(mark: MarkElement, lines: readonly PaginateLine[], origin: number): number[] {
  const boxes = Array.from(mark.getClientRects(), (box) => ({ top: box.top - origin, bottom: box.bottom - origin }))
  return lines.flatMap((line, index) => (boxes.some((box) => box.bottom > line.top + 0.5 && box.top < line.bottom - 0.5) ? [index] : []))
}

export function measureMarks(block: MarkElement, lines: readonly PaginateLine[], origin: number): PaginateMark[] {
  const nodes: MarkElement[] = []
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

export function measureBlockMarks(
  measured: Pick<PaginateBlock, 'id' | 'marks'>,
  element: MarkElement,
  lines: readonly PaginateLine[],
  origin: number,
): void {
  const id = element.getAttribute('data-segnavia-id')
  if (id !== null) measured.id = id
  const marks = measureMarks(element, lines, origin)
  if (marks.length > 0) measured.marks = marks
}

export function embeddedComposerMarkFunctions(): string {
  return [
    embedFunction('markDepth', markDepth),
    embedFunction('markLineIndexes', markLineIndexes),
    embedFunction('measureMarks', measureMarks),
    embedFunction('measureBlockMarks', measureBlockMarks),
  ].join('\n')
}

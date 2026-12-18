import type { PaginateBlock, PaginateLine, PaginateLineEdgeOwners } from '@segnavia/format'
import { embedFunction } from '@segnavia/html'
import { forcedPageBreak, skippableDescendantBoxDisplay } from './composer-measure.ts'
import { PAGE_LIST_START_ATTRIBUTE } from './composer-page-list.ts'
import { COMPOSITION_CONTINUATION_ATTRIBUTE } from './composer-paragraph-dom.ts'

interface MarkRange {
  getClientRects(): Iterable<{ readonly top: number; readonly bottom: number }>
  selectNodeContents(node: MarkNode): void
}

export interface MarkNode {
  readonly childNodes: Iterable<MarkNode>
  readonly nodeType: number
  readonly parentElement: MarkElement | null
  readonly textContent: string | null
}

export interface MarkElement extends MarkNode {
  readonly ownerDocument: { createRange(): MarkRange }
  getAttribute(name: string): string | null
  getClientRects(): Iterable<{ readonly top: number; readonly bottom: number }>
  hasAttribute(name: string): boolean
  matches(selector: string): boolean
  querySelector(selector: string): MarkElement | null
  querySelectorAll?(selector: string): Iterable<MarkElement>
}

export function markedOwner(element: MarkElement | null, block: MarkElement): string | undefined {
  let current = element
  while (current) {
    const id = current.getAttribute('data-segnavia-id')
    if (id !== null) return id
    if (current === block) return undefined
    current = current.parentElement
  }
  return undefined
}

export function contentLineIndexes(
  boxes: Iterable<{ readonly top: number; readonly bottom: number }>,
  lines: readonly PaginateLine[],
  origin: number,
): number[] {
  const indexes: number[] = []
  for (const box of boxes) {
    const top = box.top - origin
    const bottom = box.bottom - origin
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index]
      if (line && bottom > line.top + 0.5 && top < line.bottom - 0.5 && indexes.at(-1) !== index) indexes.push(index)
    }
  }
  return indexes
}

export interface MarkContentStyle {
  readonly breakAfter: string
  readonly breakBefore: string
  readonly display: string
  readonly position: string
}

export function isMarkElement(node: MarkNode): node is MarkElement {
  return 'getAttribute' in node
}

export function markContentStyle(element: MarkElement): MarkContentStyle {
  const style: unknown = Reflect.apply(getComputedStyle, globalThis, [element])
  if (typeof style !== 'object' || style === null) return { breakAfter: '', breakBefore: '', display: '', position: '' }
  const value = (name: string) => String(Reflect.get(style, name))
  return {
    breakAfter: value('breakAfter'),
    breakBefore: value('breakBefore'),
    display: value('display'),
    position: value('position'),
  }
}

export function measureLineEdgeOwners(
  block: MarkElement,
  lines: readonly PaginateLine[],
  origin: number,
  range: MarkRange,
): PaginateLineEdgeOwners[] | undefined {
  const replacedContent = 'img,svg,video,canvas,picture,iframe,object,embed,math'
  if (block.querySelector('[data-segnavia-id]') === null) return undefined
  const owners: { first?: string; last?: string; seen: boolean }[] = lines.map(() => ({ seen: false }))
  const hold = (element: MarkElement | null, boxes: Iterable<{ readonly top: number; readonly bottom: number }>) => {
    const owner = markedOwner(element, block)
    for (const index of contentLineIndexes(boxes, lines, origin)) {
      const edge = owners[index]
      if (!edge) continue
      if (!edge.seen) {
        edge.seen = true
        if (owner !== undefined) edge.first = owner
      }
      if (owner === undefined) Reflect.deleteProperty(edge, 'last')
      else edge.last = owner
    }
  }
  const excluded = (element: MarkElement) => {
    if (element.hasAttribute('data-side-note')) return true
    const style = markContentStyle(element)
    return style.display === 'none' || style.position === 'absolute' || style.position === 'fixed'
  }
  const visit = (node: MarkNode) => {
    if (node.nodeType === 3) {
      if (!(node.textContent ?? '').trim()) return
      range.selectNodeContents(node)
      hold(node.parentElement, range.getClientRects())
      return
    }
    if (!isMarkElement(node)) return
    const element = node
    if (element !== block) {
      if (excluded(element)) return
      if (element.matches(replacedContent)) {
        hold(element, element.getClientRects())
        return
      }
    }
    for (const child of element.childNodes) visit(child)
  }
  visit(block)
  return owners.map(({ first, last }) => ({ ...(first === undefined ? {} : { first }), ...(last === undefined ? {} : { last }) }))
}

export function applyForcedBreaks(
  measured: Pick<PaginateBlock, 'breakAfter' | 'breakBefore'>,
  lines: readonly PaginateLine[],
  points: readonly number[],
): void {
  for (const point of points) {
    if (point === 0) measured.breakBefore = true
    else if (point >= lines.length) measured.breakAfter = true
    else if (lines[point]) lines[point].breakBefore = true
  }
}

// Forced breaks apply to block-level boxes only; an inline-level box, a box without a box of its own,
// and the parts of a table that are not rows report the computed value but never break the flow.
export function forcedBreakApplies(display: string): boolean {
  if (skippableDescendantBoxDisplay(display)) return false
  return !['table-cell', 'table-column', 'table-column-group', 'table-caption'].includes(display)
}

function insideContinuation(descendant: MarkElement, block: MarkElement, attribute: string): boolean {
  for (let ancestor: MarkElement | null = descendant; ancestor && ancestor !== block; ancestor = ancestor.parentElement) {
    if (ancestor.hasAttribute(attribute)) return true
  }
  return false
}

// A box whose subtree is not part of the block's galley flow: a composed continuation, a side note,
// an undisplayed box, or an absolutely or fixed positioned box.
function outsideGalleyFlow(element: MarkElement, style: MarkContentStyle, continuationAttribute: string): boolean {
  if (element.hasAttribute(continuationAttribute) || element.hasAttribute('data-side-note')) return true
  return style.display === 'none' || style.position === 'absolute' || style.position === 'fixed'
}

// The galley points where one in-flow descendant forces a page: before its first line, after its last.
function descendantBreakPoints(descendant: MarkElement, style: MarkContentStyle, lines: readonly PaginateLine[], origin: number): number[] {
  if (!forcedBreakApplies(style.display)) return []
  const before = forcedPageBreak(style.breakBefore)
  const after = forcedPageBreak(style.breakAfter)
  if (!before && !after) return []
  const indexes = contentLineIndexes(descendant.getClientRects(), lines, origin)
  const first = indexes[0]
  const last = indexes.at(-1)
  return [...(before && first !== undefined ? [first] : []), ...(after && last !== undefined ? [last + 1] : [])]
}

export function nestedForcedBreaks(
  element: MarkElement,
  lines: readonly PaginateLine[],
  origin: number,
  compositionContinuationAttribute: string,
): number[] {
  const points: number[] = []
  const visit = (parent: MarkNode) => {
    for (const node of parent.childNodes) {
      if (!isMarkElement(node)) continue
      const style = markContentStyle(node)
      if (outsideGalleyFlow(node, style, compositionContinuationAttribute)) continue
      points.push(...descendantBreakPoints(node, style, lines, origin))
      visit(node)
    }
  }
  visit(element)
  return points
}

export function measureBlockMarks(
  measured: Pick<PaginateBlock, 'breakAfter' | 'breakBefore' | 'id' | 'lineEdgeOwners'>,
  element: MarkElement,
  lines: readonly PaginateLine[],
  options: {
    readonly compositionContinuationAttribute: string
    readonly origin: number
    readonly pageListStartAttribute: string
    readonly range: MarkRange
  },
): void {
  const { compositionContinuationAttribute, origin, pageListStartAttribute, range } = options
  const id = element.getAttribute('data-segnavia-id')
  if (id !== null) measured.id = id
  const lineEdgeOwners = measureLineEdgeOwners(element, lines, origin, range)
  if (lineEdgeOwners) measured.lineEdgeOwners = lineEdgeOwners
  if (element.hasAttribute(pageListStartAttribute)) measured.breakBefore = true
  const forcedBreaks = nestedForcedBreaks(element, lines, origin, compositionContinuationAttribute)
  for (const start of element.querySelectorAll?.(`[${pageListStartAttribute}]`) ?? []) {
    if (insideContinuation(start, element, compositionContinuationAttribute)) continue
    const line = contentLineIndexes(start.getClientRects(), lines, origin)[0]
    if (line !== undefined) forcedBreaks.push(line)
  }
  applyForcedBreaks(measured, lines, forcedBreaks)
}

export const embeddedComposerMarkFunctionValues = [
  ['markedOwner', markedOwner],
  ['isMarkElement', isMarkElement],
  ['contentLineIndexes', contentLineIndexes],
  ['markContentStyle', markContentStyle],
  ['measureLineEdgeOwners', measureLineEdgeOwners],
  ['applyForcedBreaks', applyForcedBreaks],
  ['forcedBreakApplies', forcedBreakApplies],
  ['insideContinuation', insideContinuation],
  ['outsideGalleyFlow', outsideGalleyFlow],
  ['descendantBreakPoints', descendantBreakPoints],
  ['nestedForcedBreaks', nestedForcedBreaks],
  ['measureBlockMarks', measureBlockMarks],
] as const

export function embeddedComposerMarkFunctions(): string {
  return [
    `var PAGE_LIST_START_ATTRIBUTE=${JSON.stringify(PAGE_LIST_START_ATTRIBUTE)};`,
    `var COMPOSITION_CONTINUATION_ATTRIBUTE=${JSON.stringify(COMPOSITION_CONTINUATION_ATTRIBUTE)};`,
    ...embeddedComposerMarkFunctionValues.map(([name, fn]) =>
      embedFunction(name === 'measureBlockMarks' ? 'measureBlockMarksWithAttributes' : name, fn),
    ),
    'var measureBlockMarks=function(measured,element,lines,origin,range){return measureBlockMarksWithAttributes(' +
      'measured,element,lines,{compositionContinuationAttribute:COMPOSITION_CONTINUATION_ATTRIBUTE,' +
      'origin:origin,pageListStartAttribute:PAGE_LIST_START_ATTRIBUTE,range:range});};',
  ].join('\n')
}

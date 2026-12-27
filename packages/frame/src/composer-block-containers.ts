import { insideSideNote } from './composer-line-range.ts'
import type { MeasuredLineBox } from './composer-measure.ts'

export interface MeasuredBlockContainer {
  start: number
  end: number
  orphans: number
  widows: number
}

interface BlockConstraintContext {
  lines: readonly MeasuredLineBox[]
  element: Element
  origin: number
  style: CSSStyleDeclaration
}

export function lineWithinBox(line: MeasuredLineBox, box: Pick<MeasuredLineBox, 'top' | 'bottom'>): boolean {
  const middle = (line.top + line.bottom) / 2
  return middle >= box.top - 0.5 && middle <= box.bottom + 0.5
}

export function measuredCandidateRun(
  lines: readonly MeasuredLineBox[],
  candidate: Pick<MeasuredLineBox, 'top' | 'bottom'>,
): { start: number; end: number } | undefined {
  const indexes = lines.flatMap((line, index) => {
    return lineWithinBox(line, candidate) ? [index] : []
  })
  const start = indexes[0]
  const last = indexes.at(-1)
  return start === undefined || last === undefined ? undefined : { start, end: last + 1 }
}

export function inlineLevelDisplay(display: string): boolean {
  return display.split(' ')[0]?.startsWith('inline') === true
}

export function skippableDescendantBoxDisplay(display: string): boolean {
  return (
    display === 'none' ||
    display === 'contents' ||
    inlineLevelDisplay(display) ||
    display === 'ruby' ||
    display === 'ruby-base' ||
    display === 'ruby-text'
  )
}

export function blockContainerDisplay(display: string): boolean {
  return ['block', 'flow-root', 'list-item', 'inline-block', 'table-cell', 'table-caption'].includes(display)
}

export function measuredBlockConstraints(display: string, orphans: number, widows: number): { orphans?: number; widows?: number } {
  if (!blockContainerDisplay(display)) return {}
  return {
    ...(Number.isFinite(orphans) && orphans > 0 ? { orphans } : {}),
    ...(Number.isFinite(widows) && widows > 0 ? { widows } : {}),
  }
}

export function directlyHoldsInlineContent(element: Element): boolean {
  const holdsText = Array.from(element.childNodes).some((child) => child.nodeType === 3 && /\S/.test(child.textContent ?? ''))
  return holdsText || Array.from(element.children).some((child) => inlineLevelDisplay(getComputedStyle(child).display))
}

export function insidePositionedBox(candidate: Element, measuredElement: Element): boolean {
  let current: Element | null = candidate
  while (current) {
    const position = getComputedStyle(current).position
    if (position === 'absolute' || position === 'fixed') return true
    if (current === measuredElement) return false
    current = current.parentElement
  }
  return false
}

export function measuredBlockContainers(lines: readonly MeasuredLineBox[], element: Element, origin: number): MeasuredBlockContainer[] {
  const measured: MeasuredBlockContainer[] = []
  for (const candidate of element.querySelectorAll('*')) {
    if (insideSideNote(candidate) || candidate.closest('table') || candidate.querySelector('table')) continue
    const style = getComputedStyle(candidate)
    if (!blockContainerDisplay(style.display) || insidePositionedBox(candidate, element)) continue
    if (!directlyHoldsInlineContent(candidate)) continue
    const constraints = measuredBlockConstraints(style.display, Number.parseInt(style.orphans, 10), Number.parseInt(style.widows, 10))
    if (constraints.orphans === undefined || constraints.widows === undefined) continue
    const box = candidate.getBoundingClientRect()
    const run = measuredCandidateRun(lines, { top: box.top - origin, bottom: box.bottom - origin })
    if (run) measured.push({ ...run, orphans: constraints.orphans, widows: constraints.widows })
  }
  return measured
}

export function measureBlockConstraints(
  measured: { blockContainers?: MeasuredBlockContainer[]; orphans?: number; widows?: number },
  context: BlockConstraintContext,
): void {
  const { lines, element, origin, style } = context
  const constraints = measuredBlockConstraints(style.display, Number.parseInt(style.orphans, 10), Number.parseInt(style.widows, 10))
  if (constraints.orphans !== undefined) measured.orphans = constraints.orphans
  if (constraints.widows !== undefined) measured.widows = constraints.widows
  const containers = measuredBlockContainers(lines, element, origin)
  if (containers.length > 0) measured.blockContainers = containers
}

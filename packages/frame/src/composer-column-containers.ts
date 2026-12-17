import { embedFunction } from '@segnavia/html'
import {
  authorColumnCount,
  authorColumnGap,
  type AuthorColumnPlacement,
  authorColumnWidth,
  uniformTransformScale,
} from './composer-column-geometry.ts'
import type { AuthorColumnChildBox } from './composer-column-pruning.ts'
import { embeddedComposerColumnPruningFunctions } from './composer-column-pruning.ts'
import { type AuthorColumnRun, type Box, measuredAuthorColumnRuns } from './composer-column-runs.ts'
import { type ComputedStyles, computedStyleFor } from './composer-computed-style.ts'

export { type AuthorColumnRun, measuredAuthorColumnRuns } from './composer-column-runs.ts'
export { authorColumnCount, authorColumnGap, authorColumnWidth, uniformTransformScale } from './composer-column-geometry.ts'
export { flowTextArea, type MeasuredLineBox } from './composer-measure.ts'

import type { MeasuredLineBox } from './composer-measure.ts'

export interface AuthorColumnGeometry {
  flow: Element
  block: Element
  container: HTMLElement
  columns: number
  gap: number
  width: number
  scale: number
  blockSegment?: Box
  segments: Box[]
  children: AuthorColumnChildBox[]
}

interface PrepareColumnContainerOptions {
  block: Element
  flow: Element
  columns: number
  property: 'column-count' | 'data-columns'
}

function columnElementName(element: Element): string {
  const tag = element.tagName.toLowerCase()
  const id = element.getAttribute('id')
  const firstClass = (element.getAttribute('class') ?? '').trim().split(/\s+/)[0]
  return `${tag}${id ? `#${id}` : firstClass ? `.${firstClass}` : ''}`
}

function definiteBlockSize(element: Element): boolean {
  return element.computedStyleMap().get('block-size')?.toString() !== 'auto'
}

function authorColumnContentWidth(element: HTMLElement, style: CSSStyleDeclaration, scale: number): number {
  const borderBox = element.getBoundingClientRect().width / scale
  const edges = ['borderInlineStartWidth', 'borderInlineEndWidth', 'paddingInlineStart', 'paddingInlineEnd'] as const
  return borderBox - edges.reduce((sum, edge) => sum + (Number.parseFloat(style[edge]) || 0), 0)
}

function refusePaintedColumnContainer(container: HTMLElement, style: CSSStyleDeclaration): void {
  for (const property of ['borderInlineStartWidth', 'borderInlineEndWidth'] as const) {
    if ((Number.parseFloat(style[property]) || 0) > 0) {
      const cssProperty = property === 'borderInlineStartWidth' ? 'border-inline-start-width' : 'border-inline-end-width'
      throw new Error(`${columnElementName(container)} has a non-zero ${cssProperty}; remove the inline border to clear this refusal.`)
    }
  }
  if (style.backgroundImage !== 'none') {
    throw new Error(`${columnElementName(container)} has a background-image; remove the background image to clear this refusal.`)
  }
  if (style.backgroundColor !== 'transparent' && style.backgroundColor !== 'rgba(0, 0, 0, 0)') {
    throw new Error(`${columnElementName(container)} has a background-color; make it transparent to clear this refusal.`)
  }
}

function ancestorScale(container: Element, flow: Element, styles: ComputedStyles): number {
  let scale = 1
  for (let ancestor = container.parentElement; ancestor; ancestor = ancestor.parentElement) {
    const transform = computedStyleFor(ancestor, styles).transform
    const held = uniformTransformScale(transform)
    if (held === undefined) {
      throw new Error(
        `${columnElementName(ancestor)} has a transform that is not a uniform scale and translation; ` +
          "remove that element's transform to clear this refusal.",
      )
    }
    scale *= held
    if (ancestor === flow) break
  }
  return scale
}

function spannersFor(container: HTMLElement, styles: ComputedStyles): HTMLElement[] {
  const spanners: HTMLElement[] = []
  for (const descendant of container.querySelectorAll<HTMLElement>('*')) {
    if (computedStyleFor(descendant, styles).columnSpan !== 'all') continue
    if (descendant.parentElement !== container) {
      throw new Error(
        `${columnElementName(descendant)} has column-span: all but is not a direct child of ${columnElementName(container)}; ` +
          'move it directly into the column container or remove column-span to clear this refusal.',
      )
    }
    spanners.push(descendant)
  }
  return spanners
}

function prepareColumnContainer(
  container: HTMLElement,
  options: PrepareColumnContainerOptions,
  styles: ComputedStyles,
): AuthorColumnGeometry {
  const { block, flow, columns, property } = options
  const style = computedStyleFor(container, styles)
  if (columns > 12) {
    throw new Error(
      `${columnElementName(container)} has ${property}: ${String(columns)}; ` +
        `reduce ${property} to an integer from 1 to 12 to clear this refusal.`,
    )
  }
  if (style.columnFill === 'auto' && definiteBlockSize(container)) {
    throw new Error(
      `${columnElementName(container)} has column-fill: auto with a definite block-size; ` +
        'use column-fill: balance or remove the definite block-size to clear this refusal.',
    )
  }
  if (style.columnRuleStyle !== 'none' && (Number.parseFloat(style.columnRuleWidth) || 0) > 0) {
    throw new Error(`${columnElementName(container)} has a column-rule; remove column-rule to clear this refusal.`)
  }
  refusePaintedColumnContainer(container, style)
  const scale = ancestorScale(container, flow, styles)
  const gap = authorColumnGap(style.columnGap, style.fontSize)
  const fullWidth = authorColumnContentWidth(container, style, scale)
  const width = authorColumnWidth(fullWidth, columns, gap)
  const spanners = spannersFor(container, styles)
  container.style.columnCount = '1'
  const edgeSize = style.boxSizing === 'border-box' ? container.getBoundingClientRect().width / scale - fullWidth : 0
  container.style.inlineSize = `${String(width + edgeSize)}px`
  for (const spanner of spanners) spanner.style.marginInlineEnd = `${String(-(fullWidth - width))}px`
  return { flow, block, container, columns, gap, width, scale, segments: [], children: [] }
}

export function prepareAuthorColumnContainers(
  flow: Element,
  block: Element,
  records: AuthorColumnGeometry[],
  styles: ComputedStyles,
): void {
  const containers: { element: HTMLElement; columns: number; property: 'column-count' | 'data-columns' }[] = []
  const candidates = block instanceof HTMLElement ? [block, ...block.querySelectorAll<HTMLElement>('*')] : []
  for (const element of candidates) {
    const candidate = authorColumnCandidate(element, block, styles)
    if (candidate) containers.push(candidate)
  }
  refuseNestedColumnContainers(block, containers)
  refuseOverlappingColumnContainers(containers)
  for (const candidate of containers) {
    if (!records.some((record) => record.container === candidate.element)) {
      records.push(
        prepareColumnContainer(candidate.element, { block, flow, columns: candidate.columns, property: candidate.property }, styles),
      )
    }
  }
}

type AuthorColumnCandidate = ReturnType<typeof authorColumnCandidate> & {}

function refuseNestedColumnContainers(block: Element, containers: AuthorColumnCandidate[]): void {
  for (const candidate of containers) {
    const parent = containers.find((held) => held.element !== candidate.element && held.element.contains(candidate.element))
    if (parent) refuseNestedColumnContainer(candidate, parent.element)
  }
  const outerColumns = Number.parseInt(block.getAttribute('data-columns') ?? '', 10)
  if (outerColumns > 1) {
    const inner = containers.find((candidate) => candidate.element !== block)
    if (inner) refuseNestedColumnContainer(inner, block)
  }
}

function refuseNestedColumnContainer(candidate: AuthorColumnCandidate, parent: Element): never {
  throw new Error(
    `${columnElementName(candidate.element)} has ${candidate.property}: ${String(candidate.columns)} inside ` +
      `${columnElementName(parent)}; remove the inner ${candidate.property} or move it outside ` +
      'the outer column container to clear this refusal.',
  )
}

function refuseOverlappingColumnContainers(containers: AuthorColumnCandidate[]): void {
  for (let index = 0; index < containers.length; index += 1) {
    const first = containers[index]
    if (!first) continue
    const firstRect = first.element.getBoundingClientRect()
    for (const second of containers.slice(index + 1)) {
      const secondRect = second.element.getBoundingClientRect()
      if (firstRect.bottom <= secondRect.top || secondRect.bottom <= firstRect.top) continue
      throw new Error(
        `${columnElementName(first.element)} and ${columnElementName(second.element)} are column containers with overlapping ` +
          'block extents; separate their block extents to clear this refusal.',
      )
    }
  }
}

function authorColumnCandidate(
  element: HTMLElement,
  block: Element,
  styles: ComputedStyles,
): { element: HTMLElement; columns: number; property: 'column-count' | 'data-columns' } | undefined {
  const style = computedStyleFor(element, styles)
  const columns = authorColumnCount(style.columnCount, element.getAttribute('data-columns'))
  const computedCount = Number.parseInt(style.columnCount, 10)
  if (!(columns > 1) || (element === block && element.hasAttribute('data-columns'))) return undefined
  const property = Number.isInteger(computedCount) && computedCount > 1 ? 'column-count' : 'data-columns'
  return { element, columns, property }
}

export function prepareFlowColumnContainers(
  flow: Element,
  width: number,
  pageGap: number,
  context: { records: AuthorColumnGeometry[]; styles: ComputedStyles },
): void {
  const { records, styles } = context
  for (const block of flow.children) {
    const columnsAttribute = block.getAttribute('data-columns')
    if (columnsAttribute && block instanceof HTMLElement) {
      const style = computedStyleFor(block, styles)
      const margins = (Number.parseFloat(style.marginInlineStart) || 0) + (Number.parseFloat(style.marginInlineEnd) || 0)
      block.style.boxSizing = 'border-box'
      block.style.inlineSize = `${String(authorColumnWidth(width, Number.parseInt(columnsAttribute, 10), pageGap) - margins)}px`
    }
    prepareAuthorColumnContainers(flow, block, records, styles)
  }
}

export function measureBlockAuthorColumns(
  measured: { columns?: number; columnRuns?: AuthorColumnRun[] },
  element: Element,
  options: { lines: readonly MeasuredLineBox[]; origin: number; records: AuthorColumnGeometry[] },
): void {
  const { lines, origin, records } = options
  const columnsAttribute = element.getAttribute('data-columns')
  if (columnsAttribute) measured.columns = Number.parseInt(columnsAttribute, 10)
  const runs = recordAuthorColumnGeometry(element, lines, origin, records)
  if (runs.length) measured.columnRuns = runs
}

export function recordAuthorColumnGeometry(
  block: Element,
  lines: readonly MeasuredLineBox[],
  origin: number,
  records: AuthorColumnGeometry[],
): AuthorColumnRun[] {
  const runs: AuthorColumnRun[] = []
  for (const record of records) {
    if (record.block !== block) continue
    record.blockSegment = { top: lines[0]?.top ?? 0, bottom: lines.at(-1)?.bottom ?? 0 }
    const rect = record.container.getBoundingClientRect()
    const spanners = Array.from(record.container.children).flatMap((child) => {
      if (getComputedStyle(child).columnSpan !== 'all') return []
      const box = child.getBoundingClientRect()
      return [{ top: box.top - origin, bottom: box.bottom - origin }]
    })
    const measured = measuredAuthorColumnRuns(lines, { top: rect.top - origin, bottom: rect.bottom - origin }, spanners, record.columns)
    record.segments = measured.map((run) => ({ top: lines[run.start]?.top ?? 0, bottom: lines[run.end - 1]?.bottom ?? 0 }))
    record.children = Array.from(record.container.children).flatMap((child) => {
      if (!(child instanceof HTMLElement)) return []
      const childRect = child.getBoundingClientRect()
      return [
        {
          element: child,
          top: childRect.top - origin,
          bottom: childRect.bottom - origin,
        },
      ]
    })
    runs.push(...measured)
  }
  return runs.sort((left, right) => left.start - right.start)
}

export function authorColumnWindowPlacement(
  records: readonly AuthorColumnGeometry[],
  flow: Element,
  window: { start: number; end: number; columns: number },
): AuthorColumnPlacement | undefined {
  const record = records.find(
    (candidate) =>
      candidate.flow === flow &&
      candidate.blockSegment !== undefined &&
      window.end > candidate.blockSegment.top &&
      window.start < candidate.blockSegment.bottom &&
      candidate.columns === window.columns &&
      candidate.segments.some((segment) => window.end > segment.top && window.start < segment.bottom),
  )
  if (!record) return undefined
  const flowRect = flow.getBoundingClientRect()
  const rect = record.container.getBoundingClientRect()
  const style = getComputedStyle(record.container)
  const direction = getComputedStyle(flow).direction
  const contentStart = (Number.parseFloat(style.borderInlineStartWidth) || 0) + (Number.parseFloat(style.paddingInlineStart) || 0)
  const offset = (direction === 'rtl' ? flowRect.right - rect.right : rect.left - flowRect.left) + contentStart * record.scale
  return { offset, width: record.width * record.scale, gap: record.gap * record.scale }
}

export function placeColumns(
  records: readonly AuthorColumnGeometry[],
  flow: Element,
  window: { start: number; end: number; columns: number },
  defaults: readonly [textWidth: number, gap: number],
): AuthorColumnPlacement {
  const [textWidth, gap] = defaults
  return (
    authorColumnWindowPlacement(records, flow, window) ?? {
      offset: 0,
      width: authorColumnWidth(textWidth, window.columns, gap),
      gap,
    }
  )
}

export function embeddedComposerColumnContainerFunctions(): string {
  return (
    [
      embedFunction('authorColumnCount', authorColumnCount),
      embedFunction('authorColumnGap', authorColumnGap),
      embedFunction('authorColumnWidth', authorColumnWidth),
      embedFunction('uniformTransformScale', uniformTransformScale),
      embedFunction('measuredAuthorColumnRuns', measuredAuthorColumnRuns),
      embedFunction('computedStyleFor', computedStyleFor),
      embedFunction('columnElementName', columnElementName),
      embedFunction('definiteBlockSize', definiteBlockSize),
      embedFunction('authorColumnContentWidth', authorColumnContentWidth),
      embedFunction('refusePaintedColumnContainer', refusePaintedColumnContainer),
      embedFunction('ancestorScale', ancestorScale),
      embedFunction('spannersFor', spannersFor),
      embedFunction('prepareColumnContainer', prepareColumnContainer),
      embedFunction('authorColumnCandidate', authorColumnCandidate),
      embedFunction('refuseNestedColumnContainer', refuseNestedColumnContainer),
      embedFunction('refuseNestedColumnContainers', refuseNestedColumnContainers),
      embedFunction('refuseOverlappingColumnContainers', refuseOverlappingColumnContainers),
      embedFunction('prepareAuthorColumnContainers', prepareAuthorColumnContainers),
      embedFunction('prepareFlowColumnContainers', prepareFlowColumnContainers),
      embedFunction('recordAuthorColumnGeometry', recordAuthorColumnGeometry),
      embedFunction('measureBlockAuthorColumns', measureBlockAuthorColumns),
      embedFunction('authorColumnWindowPlacement', authorColumnWindowPlacement),
      embedFunction('placeColumns', placeColumns),
    ].join('\n') + embeddedComposerColumnPruningFunctions()
  )
}

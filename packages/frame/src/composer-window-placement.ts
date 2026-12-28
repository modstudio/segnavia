import { embedFunction } from '@segnavia/html'
import { embeddedComposerWindowTrimmingFunctions } from './composer-window-trimming.ts'

export { composerWindowPlacementScript } from './composer-window-placement-script.ts'

export function correctedWindowSpacer(initial: number, galleyContentTop: number, placedContentTop: number): number {
  return initial + galleyContentTop - placedContentTop
}

export function windowSpacerProperties(offset: number): { paddingBlockStart: number; marginBlockEnd: number } {
  return { paddingBlockStart: Math.max(0, offset), marginBlockEnd: Math.min(0, offset) }
}

export function windowSpacerOffset(paddingBlockStart: number, marginBlockEnd: number): number {
  return paddingBlockStart + marginBlockEnd
}

export function windowContentTop(elementTop: number, flowOriginTop: number): number {
  return elementTop - flowOriginTop
}

export type WindowPlacementChild = 'boundary' | 'content' | 'ignored' | 'note'

export function followingWindowContent(children: readonly WindowPlacementChild[], boundaryIndex: number): number | undefined {
  for (let index = boundaryIndex + 1; index < children.length; index += 1) {
    if (children[index] === 'content') return index
  }
  return undefined
}

interface WindowRange {
  start: number
  end: number
}

interface WindowBoundaryMeasurementOptions {
  origin: number
  boundaryClass: string
}

export interface WindowBoundaryMeasurements {
  anchored: boolean[]
  byAnchor: Record<number, { top: number; boundaries: number[] }>
  kinds: WindowPlacementChild[]
}

interface WindowBoundaryPlacements {
  anchored: boolean[]
  byAnchor: Record<number, number[]>
}

interface WindowPlacementElement {
  tagName: string
  classList: { contains(name: string): boolean }
  hasAttribute(name: string): boolean
  getBoundingClientRect(): { top: number }
}

interface WindowPlacementChildren {
  readonly length: number
  readonly [index: number]: WindowPlacementElement
}

export function windowPlacementKinds(children: WindowPlacementChildren, boundaryClass: string): WindowPlacementChild[] {
  return Array.from(children, (child) => {
    if (child.tagName === 'STYLE' || child.tagName === 'SCRIPT') return 'ignored'
    if (child.hasAttribute('data-side-note')) return 'note'
    return child.classList.contains(boundaryClass) ? 'boundary' : 'content'
  })
}

export function measureWindowBoundaries(
  children: WindowPlacementChildren,
  options: WindowBoundaryMeasurementOptions,
  linesFor: (element: WindowPlacementElement, origin: number) => readonly { top: number }[],
): WindowBoundaryMeasurements {
  const kinds = windowPlacementKinds(children, options.boundaryClass)
  const measurements: WindowBoundaryMeasurements = { anchored: [], byAnchor: {}, kinds }
  for (let index = 0; index < children.length; index += 1) {
    if (kinds[index] !== 'boundary') continue
    const anchorIndex = followingWindowContent(kinds, index)
    if (anchorIndex === undefined) continue
    measurements.anchored[index] = true
    const anchor = children[anchorIndex]
    if (!anchor) continue
    let held = measurements.byAnchor[anchorIndex]
    if (!held) {
      const lines = linesFor(anchor, options.origin)
      const top = lines.length ? (lines[0]?.top ?? 0) : anchor.getBoundingClientRect().top - options.origin
      held = { top, boundaries: [] }
    }
    held.boundaries.push(index)
    measurements.byAnchor[anchorIndex] = held
  }
  return measurements
}

export function windowBoundaryPlacements(measurements: WindowBoundaryMeasurements, window: WindowRange): WindowBoundaryPlacements {
  const placements: WindowBoundaryPlacements = { anchored: measurements.anchored, byAnchor: {} }
  for (const [anchorIndex, measurement] of Object.entries(measurements.byAnchor)) {
    if (measurement.top < window.start || measurement.top >= window.end) continue
    placements.byAnchor[Number(anchorIndex)] = measurement.boundaries
  }
  return placements
}

interface WindowDestinationMarker {
  id: string
  style: { cssText: string }
  setAttribute(name: string, value: string): void
}

interface WindowDestinationClone<Marker> {
  getAttribute(name: string): string | null
  removeAttribute(name: string): void
  prepend(marker: Marker): void
}

export type OpeningDestination = 'clone' | 'marker' | 'none'

// The destination covers the opening window, as the flow clone's own box does when the section starts at the window top,
// so a link that scrolls to it shows the window rather than a zero-height point at the viewport edge.
export interface WindowDestinationArea {
  start: number
  size: number
}

export function openingDestination(opening: boolean, start: number): OpeningDestination {
  if (!opening) return 'none'
  return start === 0 ? 'clone' : 'marker'
}

// A window's destination: whether the section's id stays on the clone, moves to a marker or is dropped, and the
// opening window's area in the clone's coordinates. The clone's border box starts at the flow's border edge, so the
// window's first content line sits at the window start less the flow's block-start border.
export interface WindowDestination extends WindowDestinationArea {
  kind: OpeningDestination
}

export function windowDestination(
  opening: boolean,
  window: { start: number; end: number },
  borderBlockStartWidth: string,
): WindowDestination {
  return {
    kind: openingDestination(opening, window.start),
    start: window.start - (Number.parseFloat(borderBlockStartWidth) || 0),
    size: window.end - window.start,
  }
}

export function placeWindowDestination<Marker extends WindowDestinationMarker>(
  clone: WindowDestinationClone<Marker>,
  destination: WindowDestination,
  document: { createElement(tag: string): Marker },
): void {
  const flowId = clone.getAttribute('id')
  if (destination.kind === 'clone') return
  clone.removeAttribute('id')
  if (destination.kind !== 'marker' || !flowId) return
  const marker = document.createElement('span')
  marker.id = flowId
  marker.setAttribute('aria-hidden', 'true')
  marker.style.cssText = [
    'position:absolute',
    `inset-block-start:${String(destination.start)}px`,
    'inline-size:0',
    `block-size:${String(destination.size)}px`,
    'pointer-events:none',
  ].join(';')
  clone.prepend(marker)
}

interface OpeningWindowPlan {
  pages: readonly { windows: readonly { flow: string }[] }[]
}

export interface FlowOpeningWindow {
  page: number
  window: number
}

export function flowOpeningWindows(plan: OpeningWindowPlan): Record<string, FlowOpeningWindow> {
  const openings: Record<string, FlowOpeningWindow> = {}
  for (const [pageIndex, page] of plan.pages.entries()) {
    for (const [windowIndex, window] of page.windows.entries()) {
      if (!Object.hasOwn(openings, window.flow)) openings[window.flow] = { page: pageIndex, window: windowIndex }
    }
  }
  return openings
}

export function windowOpens(openings: Record<string, FlowOpeningWindow>, flow: string, page: number, window: number): boolean {
  const opening = openings[flow]
  return opening?.page === page && opening.window === window
}

export function appendWindowBoundaries(
  clone: Element,
  boundaries: readonly number[] | undefined,
  children: HTMLCollection,
  copy: (child: Element) => Node = (child) => child.cloneNode(true),
): void {
  if (!boundaries) return
  for (const boundary of boundaries) {
    const child = children[boundary]
    if (child) clone.append(copy(child))
  }
}

interface PlacedWindow extends WindowRange {
  flow: string
  top: number
  column: number
  columns: number
}

// A composed viewport is a fixed, clipped view onto the galley: a flow window, a repeated table
// header or a page note. Size containment makes it monolithic, so the print engine never fragments
// it again at a sheet edge, which would push content whose layout box outgrows its painted box,
// such as a scaled wrapper, out of the viewport. It is a function so the frame script reaches it
// through embedFunction, which keeps its bundled name callable from the other embedded functions.
export function composedViewportStyle(): string {
  return 'position:absolute;overflow:clip;contain:size;'
}

interface WindowViewElement {
  setAttribute(name: string, value: string): void
  readonly style: { cssText: string }
}

export function createWindowView<View extends WindowViewElement>(
  document: { createElement(tag: string): View },
  window: PlacedWindow,
  placement: { width: number; gap: number; offset?: number },
): View {
  const view = document.createElement('div')
  view.setAttribute('data-segnavia-window', '')
  for (const [name, value] of Object.entries(window)) view.setAttribute(`data-${name}`, String(value))
  const offset = placement.offset ?? 0
  const inlineStart = offset + window.column * (placement.width + placement.gap)
  view.style.cssText =
    `${composedViewportStyle()}inset-block-start:${String(window.top)}px;` +
    `inset-inline-start:${String(inlineStart)}px;inline-size:${String(placement.width)}px;` +
    `block-size:${String(window.end - window.start)}px`
  return view
}

interface PositionedWindowClone {
  style: Pick<CSSStyleDeclaration, 'position' | 'visibility' | 'insetBlockStart' | 'insetInlineStart' | 'inlineSize'>
}

export function positionWindowClone(clone: PositionedWindowClone, start: number, inlineSize: number, inlineOffset = 0): void {
  clone.style.position = 'absolute'
  clone.style.visibility = 'visible'
  clone.style.insetBlockStart = `${String(-start)}px`
  clone.style.insetInlineStart = `${String(-inlineOffset)}px`
  clone.style.inlineSize = `${String(inlineSize)}px`
}

export function embeddedComposerWindowPlacementFunctions(): string {
  return [
    embeddedComposerWindowTrimmingFunctions(),
    embedFunction('composedViewportStyle', composedViewportStyle),
    embedFunction('correctedWindowSpacer', correctedWindowSpacer),
    embedFunction('appendWindowBoundaries', appendWindowBoundaries),
    embedFunction('createWindowView', createWindowView),
    embedFunction('flowOpeningWindows', flowOpeningWindows),
    embedFunction('followingWindowContent', followingWindowContent),
    embedFunction('measureWindowBoundaries', measureWindowBoundaries),
    embedFunction('openingDestination', openingDestination),
    embedFunction('windowDestination', windowDestination),
    embedFunction('placeWindowDestination', placeWindowDestination),
    embedFunction('positionWindowClone', positionWindowClone),
    embedFunction('windowBoundaryPlacements', windowBoundaryPlacements),
    embedFunction('windowOpens', windowOpens),
    embedFunction('windowPlacementKinds', windowPlacementKinds),
    embedFunction('windowContentTop', windowContentTop),
    embedFunction('windowSpacerOffset', windowSpacerOffset),
    embedFunction('windowSpacerProperties', windowSpacerProperties),
  ].join('')
}

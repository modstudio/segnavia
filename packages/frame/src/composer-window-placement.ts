import { embedFunction } from '@segnavia/html'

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

export type WindowPlacementChild = 'boundary' | 'content' | 'ignored'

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

interface WindowBoundaryOptions {
  window: WindowRange
  origin: number
  boundaryClass: string
}

interface WindowBoundaryPlacements {
  anchored: boolean[]
  byAnchor: Record<number, Node[]>
}

export function windowPlacementKinds(children: HTMLCollection, boundaryClass: string): WindowPlacementChild[] {
  return Array.from(children, (child) => {
    if (child.tagName === 'STYLE' || child.tagName === 'SCRIPT' || child.hasAttribute('data-side-note')) return 'ignored'
    return child.classList.contains(boundaryClass) ? 'boundary' : 'content'
  })
}

export function windowBoundaryPlacements(
  children: HTMLCollection,
  options: WindowBoundaryOptions,
  linesFor: (element: Element, origin: number) => readonly { top: number }[],
): WindowBoundaryPlacements {
  const kinds = windowPlacementKinds(children, options.boundaryClass)
  const placements: WindowBoundaryPlacements = { anchored: [], byAnchor: {} }
  for (const [index, child] of Array.from(children).entries()) {
    if (!child.classList.contains(options.boundaryClass)) continue
    const anchorIndex = followingWindowContent(kinds, index)
    if (anchorIndex === undefined) continue
    placements.anchored[index] = true
    const anchor = children[anchorIndex]
    if (!anchor) continue
    const lines = linesFor(anchor, options.origin)
    const top = lines.length ? (lines[0]?.top ?? 0) : anchor.getBoundingClientRect().top - options.origin
    if (top < options.window.start || top >= options.window.end) continue
    const held = placements.byAnchor[anchorIndex] ?? []
    held.push(child.cloneNode(true))
    placements.byAnchor[anchorIndex] = held
  }
  return placements
}

export function placeWindowDestination(clone: Element, opening: boolean, start: number, document: Pick<Document, 'createElement'>): void {
  const flowId = clone.getAttribute('id')
  clone.removeAttribute('id')
  if (!opening || !flowId) return
  const destination = document.createElement('span')
  destination.id = flowId
  destination.setAttribute('aria-hidden', 'true')
  destination.style.cssText = `position:absolute;inset-block-start:${String(start)}px;inline-size:0;block-size:0`
  clone.prepend(destination)
}

export function appendWindowBoundaries(clone: Element, boundaries: readonly Node[] | undefined): void {
  if (!boundaries) return
  for (const boundary of boundaries) clone.append(boundary)
}

interface PlacedWindow extends WindowRange {
  flow: string
  top: number
  column: number
  columns: number
}

export function createWindowView(
  document: Pick<Document, 'createElement'>,
  window: PlacedWindow,
  width: number,
  columnGap: number,
): HTMLElement {
  const view = document.createElement('div')
  view.setAttribute('data-segnavia-window', '')
  for (const [name, value] of Object.entries(window)) view.setAttribute(`data-${name}`, String(value))
  const inlineStart = window.column * (width + columnGap)
  view.style.cssText =
    `position:absolute;overflow:clip;inset-block-start:${String(window.top)}px;` +
    `inset-inline-start:${String(inlineStart)}px;inline-size:${String(width)}px;` +
    `block-size:${String(window.end - window.start)}px`
  return view
}

export function positionWindowClone(clone: HTMLElement, start: number, inlineSize: number): void {
  clone.style.position = 'absolute'
  clone.style.visibility = 'visible'
  clone.style.insetBlockStart = `${String(-start)}px`
  clone.style.insetInlineStart = '0'
  clone.style.inlineSize = `${String(inlineSize)}px`
}

export function embeddedComposerWindowPlacementFunctions(): string {
  return [
    embedFunction('correctedWindowSpacer', correctedWindowSpacer),
    embedFunction('appendWindowBoundaries', appendWindowBoundaries),
    embedFunction('createWindowView', createWindowView),
    embedFunction('followingWindowContent', followingWindowContent),
    embedFunction('placeWindowDestination', placeWindowDestination),
    embedFunction('positionWindowClone', positionWindowClone),
    embedFunction('windowBoundaryPlacements', windowBoundaryPlacements),
    embedFunction('windowPlacementKinds', windowPlacementKinds),
    embedFunction('windowContentTop', windowContentTop),
    embedFunction('windowSpacerOffset', windowSpacerOffset),
    embedFunction('windowSpacerProperties', windowSpacerProperties),
  ].join('')
}

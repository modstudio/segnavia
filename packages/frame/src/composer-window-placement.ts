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

interface WindowBoundaryPlacements {
  anchored: boolean[]
  byAnchor: Record<number, Element[]>
}

export function windowBoundaryPlacements(
  children: HTMLCollection,
  window: WindowRange,
  origin: number,
  boundaryClass: string,
  linesFor: (element: Element, origin: number) => readonly { top: number }[],
): WindowBoundaryPlacements {
  const kinds: WindowPlacementChild[] = []
  for (let index = 0; index < children.length; index += 1) {
    const child = children[index]
    if (!child) {
      kinds.push('ignored')
      continue
    }
    const ignored = child.tagName === 'STYLE' || child.tagName === 'SCRIPT' || child.hasAttribute('data-side-note')
    kinds.push(ignored ? 'ignored' : child.classList.contains(boundaryClass) ? 'boundary' : 'content')
  }
  const placements: WindowBoundaryPlacements = { anchored: [], byAnchor: {} }
  for (let index = 0; index < children.length; index += 1) {
    const child = children[index]
    if (!child?.classList.contains(boundaryClass)) continue
    const anchorIndex = followingWindowContent(kinds, index)
    if (anchorIndex === undefined) continue
    placements.anchored[index] = true
    const anchor = children[anchorIndex]
    if (!anchor) continue
    const lines = linesFor(anchor, origin)
    const top = lines.length ? (lines[0]?.top ?? 0) : anchor.getBoundingClientRect().top - origin
    if (top < window.start || top >= window.end) continue
    const held = placements.byAnchor[anchorIndex] ?? []
    held.push(child.cloneNode(true) as Element)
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

export function appendWindowBoundaries(clone: Element, boundaries: readonly Element[] | undefined): void {
  if (!boundaries) return
  for (let index = 0; index < boundaries.length; index += 1) clone.append(boundaries[index] as Element)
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
    embedFunction('followingWindowContent', followingWindowContent),
    embedFunction('placeWindowDestination', placeWindowDestination),
    embedFunction('positionWindowClone', positionWindowClone),
    embedFunction('windowBoundaryPlacements', windowBoundaryPlacements),
    embedFunction('windowContentTop', windowContentTop),
    embedFunction('windowSpacerOffset', windowSpacerOffset),
    embedFunction('windowSpacerProperties', windowSpacerProperties),
  ].join('')
}

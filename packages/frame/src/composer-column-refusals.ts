import { embedFunction } from '@segnavia/html'

export interface AuthorColumnCandidate {
  element: HTMLElement
  columns: number
  property: 'column-count' | 'data-columns'
}

export function columnElementName(element: Element): string {
  const tag = element.tagName.toLowerCase()
  const id = element.getAttribute('id')
  const firstClass = (element.getAttribute('class') ?? '').trim().split(/\s+/)[0]
  return `${tag}${id ? `#${id}` : firstClass ? `.${firstClass}` : ''}`
}

export function refusePaintedColumnContainer(container: HTMLElement, style: CSSStyleDeclaration): void {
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

function refuseNestedColumnContainer(candidate: AuthorColumnCandidate, parent: Element): never {
  throw new Error(
    `${columnElementName(candidate.element)} has ${candidate.property}: ${String(candidate.columns)} inside ` +
      `${columnElementName(parent)}; remove the inner ${candidate.property} or move it outside ` +
      'the outer column container to clear this refusal.',
  )
}

export function refuseNestedColumnContainers(block: Element, containers: AuthorColumnCandidate[]): void {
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

export function refuseOverlappingColumnContainers(containers: AuthorColumnCandidate[]): void {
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

export function embeddedComposerColumnRefusalFunctions(): string {
  return [
    embedFunction('columnElementName', columnElementName),
    embedFunction('refusePaintedColumnContainer', refusePaintedColumnContainer),
    embedFunction('refuseNestedColumnContainer', refuseNestedColumnContainer),
    embedFunction('refuseNestedColumnContainers', refuseNestedColumnContainers),
    embedFunction('refuseOverlappingColumnContainers', refuseOverlappingColumnContainers),
  ].join('\n')
}

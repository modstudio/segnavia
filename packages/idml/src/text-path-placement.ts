// Reads the type on a path a page item holds, with the item's geometry to set it on.
import { type Element, isTag } from 'domhandler'
import type { IdmlTextPath } from './types.ts'
import { attribute, localName } from './xml.ts'

export type ItemTransform = [number, number, number, number, number, number]

const EPSILON = 1e-3

// Turning and moving keep the size and the handedness of the text; anything else does not.
function transformKind([a, b, c, d]: ItemTransform): IdmlTextPath['transform'] {
  if (a * d - b * c < 0) return 'mirrored'
  const rigid = Math.abs(a - d) < EPSILON && Math.abs(b + c) < EPSILON && Math.abs(Math.hypot(a, b) - 1) < EPSILON
  return rigid ? 'rigid' : 'scaled'
}

export function textPathElements(element: Element): Element[] {
  return element.children.filter((child): child is Element => isTag(child) && localName(child.name) === 'TextPath')
}

const painted = (color: string | undefined): boolean => color !== undefined && !color.endsWith('/None') && color !== 'None'

/** A shape that only carries text: it has no fill and no stroke of its own to draw. */
export function carriesOnlyText(element: Element): boolean {
  if (textPathElements(element).length === 0) return false
  const stroked = painted(attribute(element, 'StrokeColor')) && Number(attribute(element, 'StrokeWeight')) > 0
  return !stroked && !painted(attribute(element, 'FillColor'))
}

export function textPathsOf(
  element: Element,
  matrix: ItemTransform,
  location: string,
): Omit<IdmlTextPath, 'paths' | 'bounds' | 'hidden' | 'layer'>[] {
  return textPathElements(element).flatMap((path) => {
    const story = attribute(path, 'ParentStory')
    if (!story) return []
    return [
      {
        id: attribute(path, 'Self') ?? story,
        story,
        settings: { ...path.attribs },
        strokeWeight: Number(attribute(element, 'StrokeWeight')) || 0,
        transform: transformKind(matrix),
        location,
      },
    ]
  })
}

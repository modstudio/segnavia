import { type AnyNode, type Element, isTag } from 'domhandler'
import { framePreference } from './frame-preferences.ts'
import { carriesOnlyText, type ItemTransform, textPathsOf } from './text-path-placement.ts'
import type { IdmlBounds, IdmlFramePreference, IdmlPageItem, IdmlPolygon, IdmlTextPath, IdmlUnmappedPlacement, ItemState } from './types.ts'
import { GRAPHIC_ELEMENTS, SHAPE_ELEMENTS } from './unsupported-elements.ts'
import { attribute, elements, localName } from './xml.ts'

type Transform = ItemTransform
type Point = [number, number]
const IDENTITY: Transform = [1, 0, 0, 1, 0, 0]

export function itemTransform(value: string | undefined): Transform {
  const values = (value ?? '').trim().split(/\s+/).map(Number)
  return values.length === 6 && values.every(Number.isFinite) ? (values as Transform) : IDENTITY
}

function transform(element: Element): Transform {
  return itemTransform(attribute(element, 'ItemTransform'))
}

function compose(parent: Transform, child: Transform): Transform {
  const [a, b, c, d, x, y] = parent
  const [e, f, g, h, u, v] = child
  return [a * e + c * f, b * e + d * f, a * g + c * h, b * g + d * h, a * u + c * v + x, b * u + d * v + y]
}

export function applyTransform(value: Transform, point: Point): Point {
  return [value[0] * point[0] + value[2] * point[1] + value[4], value[1] * point[0] + value[3] * point[1] + value[5]]
}

export function pointValue(value: string | undefined, fallback?: Point): Point | undefined {
  const values = (value ?? '').trim().split(/\s+/).map(Number)
  return values.length === 2 && values.every(Number.isFinite) ? (values as Point) : fallback
}

export function pageArea(element: Element): Point[] | undefined {
  const value = (attribute(element, 'GeometricBounds') ?? '').trim().split(/\s+/).map(Number)
  if (value.length !== 4 || !value.every(Number.isFinite)) return undefined
  const [top, left, bottom, right] = value as [number, number, number, number]
  const matrix = transform(element)
  return [
    applyTransform(matrix, [left, top]),
    applyTransform(matrix, [right, top]),
    applyTransform(matrix, [right, bottom]),
    applyTransform(matrix, [left, bottom]),
  ]
}

export function placementBounds(points: Point[]): IdmlBounds | undefined {
  if (points.length === 0) return undefined
  const xs = points.map(([x]) => x)
  const ys = points.map(([, y]) => y)
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) }
}

function frameBounds(element: Element, matrix: Transform): IdmlBounds | undefined {
  const anchors = elements(element)
    .map((candidate) => attribute(candidate, 'Anchor'))
    .filter((value): value is string => value !== undefined)
    .map((value) => value.trim().split(/\s+/).map(Number))
    .filter((value): value is Point => value.length === 2 && value.every(Number.isFinite))
    .map((point) => applyTransform(matrix, point))
  return placementBounds(anchors)
}

export function contains(area: Point[], [x, y]: Point): boolean {
  let inside = false
  for (let index = 0, previous = area.length - 1; index < area.length; previous = index, index += 1) {
    const [xi, yi] = area[index] as Point
    const [xj, yj] = area[previous] as Point
    if (yi === yj && y === yi && x >= Math.min(xi, xj) && x <= Math.max(xi, xj)) return true
    if (yi > y !== yj > y && x <= ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

export interface FramePlacement extends ItemState {
  id: string
  story: string
  bounds?: IdmlBounds
  center?: Point
  preference?: IdmlFramePreference
  location: string
}

interface PolygonPlacement extends ItemState {
  polygon: IdmlPolygon
  bounds: IdmlBounds
  center: Point
  group: string
}
interface LinkPlacement extends ItemState {
  bounds?: IdmlBounds
  center?: Point
  uri: string
  location: string
}
interface UnmappedPlacement extends IdmlUnmappedPlacement, ItemState {
  center?: Point
}
export interface SpreadPlacements {
  frames: FramePlacement[]
  polygons: PolygonPlacement[]
  links: LinkPlacement[]
  unmapped: UnmappedPlacement[]
  items: IdmlPageItem[]
  textPaths: IdmlTextPath[]
}

/** The layer field of anything placed, left out where the file names none. */
export const onLayer = (layer: string | undefined): { layer?: string } => (layer === undefined ? {} : { layer })

/** A page item's layer and visibility, which a group passes to what it holds. */
export function itemState(attributes: Record<string, string>, inherited: Omit<IdmlPageItem, 'location'>): Omit<IdmlPageItem, 'location'> {
  const layer = attributes['ItemLayer'] ?? inherited.layer
  return { ...onLayer(layer), hidden: inherited.hidden || attributes['Visible'] === 'false' }
}

function centered(box: IdmlBounds): Point {
  return [(box.left + box.right) / 2, (box.top + box.bottom) / 2]
}

function framePlacement(element: Element, matrix: Transform, location: string): FramePlacement | undefined {
  const story = attribute(element, 'ParentStory')
  if (!story) return undefined
  const box = frameBounds(element, matrix)
  const preference = framePreference(element, location)
  return {
    id: attribute(element, 'Self') ?? story,
    story,
    ...(box ? { bounds: box, center: centered(box) } : {}),
    ...(preference ? { preference } : {}),
    location,
  }
}

function pointAttribute(element: Element, name: string, fallback?: Point): Point | undefined {
  return pointValue(attribute(element, name), fallback)
}

function geometryPaths(element: Element, matrix: Transform): IdmlPolygon['paths'] {
  return elements(element, 'GeometryPathType').flatMap((path) => {
    const points = elements(path, 'PathPointType').flatMap((candidate) => {
      const anchor = pointAttribute(candidate, 'Anchor')
      return anchor
        ? [
            {
              anchor: applyTransform(matrix, anchor),
              left: applyTransform(matrix, pointAttribute(candidate, 'LeftDirection', anchor) as Point),
              right: applyTransform(matrix, pointAttribute(candidate, 'RightDirection', anchor) as Point),
            },
          ]
        : []
    })
    return points.length > 0 ? [{ open: attribute(path, 'PathOpen') === 'true', points }] : []
  })
}

const pathBounds = (paths: IdmlPolygon['paths']): IdmlBounds | undefined =>
  placementBounds(paths.flatMap((path) => path.points.flatMap((point) => [point.anchor, point.left, point.right])))

function polygonPlacement(element: Element, matrix: Transform, location: string, group: string): PolygonPlacement | undefined {
  const paths = geometryPaths(element, matrix)
  const box = pathBounds(paths)
  if (!box) return undefined
  const weight = Number(attribute(element, 'StrokeWeight'))
  const color = attribute(element, 'StrokeColor')
  return {
    polygon: {
      paths,
      fill: attribute(element, 'FillColor') ?? 'Swatch/None',
      ...(Number.isFinite(weight) && weight > 0 && color && !color.endsWith('/None') ? { stroke: { color, weight } } : {}),
      location,
    },
    bounds: box,
    center: centered(box),
    group,
  }
}

function linkedUri(element: Element): string | undefined {
  const graphic = elements(element).find((candidate) => (GRAPHIC_ELEMENTS as readonly string[]).includes(localName(candidate.name)))
  return graphic
    ? elements(graphic, 'Link')
        .map((link) => attribute(link, 'LinkResourceURI'))
        .find((uri): uri is string => Boolean(uri))
    : undefined
}

interface PageItem {
  element: Element
  name: string
  matrix: Transform
  location: string
  group: string | undefined
  state: ItemState
}

function collectShape(result: SpreadPlacements, item: PageItem): void {
  const { element, name, matrix, location, group, state } = item
  const box = frameBounds(element, matrix)
  const uri = linkedUri(element)
  if (uri) result.links.push({ ...(box ? { bounds: box, center: centered(box) } : {}), uri, location, ...state })
  else if (name === 'Polygon') {
    const polygon = polygonPlacement(element, matrix, location, group ?? attribute(element, 'Self') ?? location)
    if (polygon) result.polygons.push({ ...polygon, ...state })
    else result.unmapped.push({ name, location, ...(box ? { center: centered(box) } : {}), ...state })
  } else result.unmapped.push({ name, location, ...(box ? { center: centered(box) } : {}), ...state })
}

function collectTextPaths(result: SpreadPlacements, { element, matrix, location, state }: PageItem): void {
  const found = textPathsOf(element, matrix, location)
  if (found.length === 0) return
  const paths = geometryPaths(element, matrix)
  const bounds = pathBounds(paths)
  for (const path of found) result.textPaths.push({ ...path, paths, ...(bounds ? { bounds } : {}), ...state })
}

function collectTerminal(result: SpreadPlacements, item: PageItem): boolean {
  if (item.name === 'TextFrame' || SHAPE_ELEMENTS.some((shape) => shape === item.name)) collectTextPaths(result, item)
  if (item.name === 'TextFrame') {
    const frame = framePlacement(item.element, item.matrix, item.location)
    if (frame) result.frames.push({ ...frame, ...item.state })
    return true
  }
  if ((SHAPE_ELEMENTS as readonly string[]).includes(item.name)) {
    if (!carriesOnlyText(item.element)) collectShape(result, item)
    return true
  }
  return false
}

interface Walk {
  node: AnyNode
  matrix: Transform
  group: string | undefined
  state: Omit<IdmlPageItem, 'location'>
}

export function spreadPlacements(spread: Element, location: string): SpreadPlacements {
  const result: SpreadPlacements = { frames: [], polygons: [], links: [], unmapped: [], items: [], textPaths: [] }
  let sequence = 0
  const outer: Omit<IdmlPageItem, 'location'> = { hidden: false }
  const pending = [...spread.children].reverse().map((node): Walk => ({ node, matrix: IDENTITY, group: undefined, state: outer }))
  while (pending.length > 0) {
    const current = pending.pop()
    if (!current || !isTag(current.node)) continue
    const name = localName(current.node.name)
    if (name === 'Page' || name === 'Spread' || name === 'MasterSpread') continue
    const matrix = ['Group', 'TextFrame', ...SHAPE_ELEMENTS].includes(name)
      ? compose(current.matrix, transform(current.node))
      : current.matrix
    const itemLocation = `${location}#${name}[${++sequence}]`
    const group = name === 'Group' ? (current.group ?? attribute(current.node, 'Self') ?? itemLocation) : current.group
    const state = itemState(current.node.attribs, current.state)
    if (name === 'TextFrame' || (SHAPE_ELEMENTS as readonly string[]).includes(name))
      result.items.push({ ...state, location: itemLocation })
    if (
      collectTerminal(result, {
        element: current.node,
        name,
        matrix,
        location: itemLocation,
        group,
        state,
      })
    )
      continue
    for (let index = current.node.children.length - 1; index >= 0; index -= 1)
      pending.push({ node: current.node.children[index] as AnyNode, matrix, group, state })
  }
  return result
}

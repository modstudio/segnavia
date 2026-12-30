// Puts a spread's placements on the pages that hold them, in page coordinates.
// A hidden item draws nothing, so none of its art reaches a page.
import type { Element } from 'domhandler'
import { isSwitchedOn } from './placed-art.ts'
import { contains, onLayer, pageArea, placementBounds, type SpreadPlacements } from './placements.ts'
import type { ReportCollector } from './report.ts'
import type { IdmlBounds, IdmlPage, IdmlPolygon } from './types.ts'

type Point = [number, number]
type FramePlacements = SpreadPlacements['frames']
type PolygonPlacements = SpreadPlacements['polygons']

const relativeBounds = (value: IdmlBounds, area: IdmlBounds): IdmlBounds => ({
  left: value.left - area.left,
  top: value.top - area.top,
  right: value.right - area.left,
  bottom: value.bottom - area.top,
})

function relativePolygon(polygon: IdmlPolygon, area: IdmlBounds): IdmlPolygon {
  const relative = ([x, y]: Point): Point => [x - area.left, y - area.top]
  return {
    ...polygon,
    paths: polygon.paths.map((path) => ({
      ...path,
      points: path.points.map((point) => ({ anchor: relative(point.anchor), left: relative(point.left), right: relative(point.right) })),
    })),
  }
}

function placeFrames(
  frames: FramePlacements,
  pageIndex: (center?: Point) => number,
  areas: (IdmlBounds | undefined)[],
  pages: IdmlPage[],
): void {
  for (const frame of frames) {
    const index = pageIndex(frame.center)
    const area = areas[index]
    const page = pages[index]
    if (!area || !page || !frame.bounds) continue
    page.bodyFrames = [
      ...(page.bodyFrames ?? []),
      { story: frame.story, bounds: relativeBounds(frame.bounds, area), location: frame.location, ...onLayer(frame.layer) },
    ]
  }
}

function placeArt(
  polygons: PolygonPlacements,
  pageIndex: (center?: Point) => number,
  areas: (IdmlBounds | undefined)[],
  pages: IdmlPage[],
): void {
  const groups = new Map<string, { index: number; layer?: string; polygons: IdmlPolygon[]; boxes: IdmlBounds[]; location: string }>()
  for (const item of polygons) {
    const index = pageIndex(item.center)
    const area = areas[index]
    if (!area || !pages[index]) continue
    // Art on two layers is shown and hidden apart, so it cannot be one drawing.
    const key = `${String(index)}:${item.group}:${item.layer ?? ''}`
    const group = groups.get(key) ?? { index, ...onLayer(item.layer), polygons: [], boxes: [], location: item.polygon.location }
    group.polygons.push(relativePolygon(item.polygon, area))
    group.boxes.push(relativeBounds(item.bounds, area))
    groups.set(key, group)
  }
  for (const group of groups.values()) {
    const page = pages[group.index]
    if (!page) continue
    const box = {
      left: Math.min(...group.boxes.map((item) => item.left)),
      top: Math.min(...group.boxes.map((item) => item.top)),
      right: Math.max(...group.boxes.map((item) => item.right)),
      bottom: Math.max(...group.boxes.map((item) => item.bottom)),
    }
    page.art = [...(page.art ?? []), { bounds: box, polygons: group.polygons, location: group.location, ...onLayer(group.layer) }]
  }
}

interface SpreadPages {
  pageIndex: (center?: Point) => number
  areas: (IdmlBounds | undefined)[]
  pages: IdmlPage[]
}

function placeTextPaths(paths: SpreadPlacements['textPaths'], { pageIndex, areas, pages }: SpreadPages, report: ReportCollector): void {
  for (const path of paths) {
    const { bounds } = path
    const index = pageIndex(bounds && [(bounds.left + bounds.right) / 2, (bounds.top + bounds.bottom) / 2])
    const area = areas[index]
    const page = pages[index]
    if (!bounds || !area || !page) {
      report.add(report.unsupportedElements, 'TextPath:off page', path.location)
      continue
    }
    const relative = { ...path, paths: relativePolygon({ paths: path.paths, fill: '', location: path.location }, area).paths }
    page.textPaths = [...(page.textPaths ?? []), { ...relative, bounds: relativeBounds(bounds, area) }]
  }
}

export function attachPlacements(placements: SpreadPlacements, pageElements: Element[], pages: IdmlPage[], report: ReportCollector): void {
  const pageAreas = pageElements.map(pageArea)
  const areas = pageAreas.map((points) => (points ? placementBounds(points) : undefined))
  const pageIndex = (center: Point | undefined) =>
    center ? pageAreas.findIndex((area) => area !== undefined && contains(area, center)) : -1
  placeFrames(placements.frames, pageIndex, areas, pages)
  placeTextPaths(placements.textPaths, { pageIndex, areas, pages }, report)
  const polygons = placements.polygons.filter(isSwitchedOn)
  placeArt(polygons, pageIndex, areas, pages)
  for (const link of placements.links) {
    if (!isSwitchedOn(link)) {
      report.link(link.uri, link.location)
      continue
    }
    const index = pageIndex(link.center)
    const area = areas[index]
    const page = pages[index]
    if (area && page && link.bounds) page.links = [...(page.links ?? []), { ...link, bounds: relativeBounds(link.bounds, area) }]
    else {
      report.link(link.uri, link.location)
      report.add(report.unsupportedElements, 'link', link.location)
    }
  }
  for (const item of placements.unmapped.filter(isSwitchedOn)) {
    const page = pages[pageIndex(item.center)]
    if (page) page.unmapped = [...(page.unmapped ?? []), { name: item.name, location: item.location, ...onLayer(item.layer) }]
    else report.add(report.unsupportedElements, item.name, item.location)
  }
  for (const item of polygons) {
    if (pageIndex(item.center) < 0) report.add(report.unsupportedElements, 'polygon art group', item.polygon.location)
  }
}

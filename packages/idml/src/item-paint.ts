// What a page item paints of its own: its fill, and a stroke where one has a width.
import type { Element } from 'domhandler'
import { paintsNothing } from './swatch-color.ts'
import type { IdmlPolygon } from './types.ts'
import { attribute } from './xml.ts'

type ItemPaint = Pick<IdmlPolygon, 'fill' | 'stroke'>

export function itemPaint(element: Element): ItemPaint {
  const weight = Number(attribute(element, 'StrokeWeight'))
  const color = attribute(element, 'StrokeColor')
  return {
    fill: attribute(element, 'FillColor') ?? 'Swatch/None',
    ...(Number.isFinite(weight) && weight > 0 && color && !paintsNothing(color) ? { stroke: { color, weight } } : {}),
  }
}

export function paintsItself(element: Element): boolean {
  const { fill, stroke } = itemPaint(element)
  return stroke !== undefined || !paintsNothing(fill)
}

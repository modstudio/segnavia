/**
 * Fit for a filled slot set on an SVG path. The browser shapes and places the
 * letters; these functions measure the line against its path and, because SVG
 * hides letters past the end of a path, continue a copy of it for a line that
 * stays too long. Each function is embedded in the frame by its source text.
 */
import type { Point } from '@segnavia/format'
import { embedFunction } from '@segnavia/html'

export interface PathPlacement {
  anchor: string
  rtl: boolean
  offset: number
  length: number
}

/**
 * The share of a line that lies before its offset, toward the path's start.
 * `text-anchor` names a side of the line in its reading direction, so rtl swaps
 * which side of the offset `start` and `end` grow toward.
 */
export function anchorLead(anchor: string, rtl: boolean): number {
  if (anchor === 'middle') return 0.5
  return (anchor === 'end') === rtl ? 0 : 1
}

/** The length of line the path holds around its offset; none when the offset is off the path. */
export function pathTextRoom({ anchor, rtl, offset, length }: PathPlacement): number {
  if (offset < 0 || offset > length) return 0
  const lead = anchorLead(anchor, rtl)
  if (lead === 0.5) return 2 * Math.min(offset, length - offset)
  return lead === 0 ? length - offset : offset
}

/** How far a line of this length reaches past each end of its path. */
export function pathOverhang(placement: PathPlacement, textLength: number): { before: number; after: number } {
  const { anchor, rtl, offset, length } = placement
  const from = offset - anchorLead(anchor, rtl) * textLength
  const to = from + textLength
  // One unit of slack keeps the last glyph's midpoint on the continued path.
  return { before: from < 0 ? 1 - from : 0, after: to > length ? to - length + 1 : 0 }
}

/**
 * Path data with a straight run before its first point and after its last. The
 * leading moveto is restated as absolute so that the commands after it keep
 * their meaning, and a closepath still returns to the original first point.
 */
export function continuedPathData(data: string, start: Point | undefined, end: Point | undefined): string | undefined {
  const number = '[+-]?(?:\\d*\\.\\d+|\\d+\\.?)(?:[eE][+-]?\\d+)?'
  const match = new RegExp(`^\\s*([Mm])\\s*(${number})[\\s,]*(${number})[\\s,]*([\\s\\S]*)$`).exec(data)
  if (!match) return undefined
  const [, move, x = '', y = '', rest = ''] = match
  // Pairs that follow a moveto without a command are linetos of its own case.
  const implicit = /^[+\-.\d]/.test(rest) ? (move === 'm' ? 'l ' : 'L ') : ''
  const lead = start ? `M ${String(start.x)} ${String(start.y)} L ${x} ${y} ` : ''
  const tail = end ? ` L ${String(end.x)} ${String(end.y)}` : ''
  return `${lead}M ${x} ${y} ${implicit}${rest}${tail}`
}

/** Whether the element sets its text on a path, marked on the text or on its textPath. */
export function isPathText(element: Element): boolean {
  if (element.namespaceURI !== 'http://www.w3.org/2000/svg') return false
  const text = element.closest('text')
  if (!text) return false
  return element.closest('textPath') !== null || (element === text && text.querySelector('textPath') !== null)
}

export function isPathSlot(element: Element): boolean {
  return element.hasAttribute('data-slot-overflow') && isPathText(element)
}

/** The one textPath the marked element stands for, or null when there is no single line to measure. */
export function markedTextPath(element: Element): SVGTextPathElement | null {
  const inner = element.closest('textPath')
  if (inner) return inner instanceof SVGTextPathElement ? inner : null
  const paths = element.querySelectorAll('textPath')
  const path = paths[0]
  if (paths.length !== 1 || !(path instanceof SVGTextPathElement)) return null
  return element.textContent.trim() === path.textContent.trim() ? path : null
}

export function referencedPath(textPath: Element): SVGPathElement | null {
  const href = textPath.getAttribute('href') ?? textPath.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ?? ''
  const found = href.startsWith('#') ? textPath.ownerDocument.getElementById(href.slice(1)) : null
  if (!(found instanceof SVGPathElement)) return null
  return found.hasAttribute('pathLength') || !found.getAttribute('d') ? null : found
}

/** The box a path's percentages and transform origin are read against. */
export function referenceBox(path: SVGPathElement, transformBox: string): { x: number; y: number; width: number; height: number } {
  if (transformBox !== 'view-box') return path.getBBox()
  const svg = path.ownerSVGElement
  const view = svg?.viewBox.baseVal
  if (view?.width) return { x: 0, y: 0, width: view.width, height: view.height }
  return { x: 0, y: 0, width: svg?.width.baseVal.value ?? 0, height: svg?.height.baseVal.value ?? 0 }
}

/** A computed pair such as `50% 10px`, in user units; `none` is no movement. */
export function lengthPair(value: string, width: number, height: number): [number, number] {
  const [x = '0', y = '0'] = value === 'none' ? [] : value.split(' ')
  const resolve = (part: string, size: number) => (part.endsWith('%') ? (Number.parseFloat(part) / 100) * size : Number.parseFloat(part))
  return [resolve(x, width), resolve(y, height)]
}

/**
 * The transform a textPath applies to its path: the path's own, never an
 * ancestor's. CSS composes `translate`, `rotate` and `scale` before `transform`,
 * about the transform origin, and computes none of them into `transform`.
 */
export function pathMatrix(path: SVGPathElement): DOMMatrix {
  const style = getComputedStyle(path)
  const box = referenceBox(path, style.transformBox)
  const [originX, originY] = lengthPair(style.transformOrigin, box.width, box.height)
  const [moveX, moveY] = lengthPair(style.translate, box.width, box.height)
  const turn = style.rotate === 'none' ? 0 : Number.parseFloat(style.rotate.split(' ').at(-1) ?? '0')
  const [scaleX = 1, scaleY = scaleX] = style.scale === 'none' ? [] : style.scale.split(' ').map(Number)
  const own = style.transform === 'none' ? new DOMMatrix() : new DOMMatrix(style.transform)
  return new DOMMatrix()
    .translate(box.x + originX + moveX, box.y + originY + moveY)
    .rotate(turn)
    .scale(scaleX, scaleY)
    .multiply(own)
    .translate(-box.x - originX, -box.y - originY)
}

export function pathLengthAsSet(path: SVGPathElement): number {
  const total = path.getTotalLength()
  const { a, b, c, d } = pathMatrix(path)
  const inline = Math.hypot(a, b)
  if (Math.abs(inline - Math.hypot(c, d)) < 1e-6 && Math.abs(a * c + b * d) < 1e-6) return total * inline
  let length = 0
  let last = path.getPointAtLength(0)
  for (let step = 1; step <= 1000; step++) {
    const next = path.getPointAtLength((total * step) / 1000)
    length += Math.hypot(a * (next.x - last.x) + c * (next.y - last.y), b * (next.x - last.x) + d * (next.y - last.y))
    last = next
  }
  return length
}

/** The point that lies `distance`, as set, straight on from one end of the path. */
export function beyondPathEnd(path: SVGPathElement, atEnd: boolean, distance: number): Point {
  const total = path.getTotalLength()
  const step = Math.min(0.5, total / 100)
  const tip = path.getPointAtLength(atEnd ? total : 0)
  const near = path.getPointAtLength(atEnd ? total - step : step)
  const span = Math.hypot(tip.x - near.x, tip.y - near.y)
  const x = (tip.x - near.x) / span
  const y = (tip.y - near.y) / span
  const { a, b, c, d } = pathMatrix(path)
  const local = distance / Math.hypot(a * x + c * y, b * x + d * y)
  return { x: tip.x + x * local, y: tip.y + y * local }
}

/** Gives this line its own continued copy of the path, leaving the authored path as it was. */
export function continuePath(textPath: SVGTextPathElement, path: SVGPathElement, placement: PathPlacement, textLength: number): void {
  const { before, after } = pathOverhang(placement, textLength)
  const data = continuedPathData(
    path.getAttribute('d') ?? '',
    before ? beyondPathEnd(path, false, before) : undefined,
    after ? beyondPathEnd(path, true, after) : undefined,
  )
  const svg = textPath.ownerSVGElement
  if (data === undefined || !svg) return
  const document = textPath.ownerDocument
  let index = 1
  while (document.getElementById(`segnavia-path-fit-${String(index)}`)) index++
  const copy = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  copy.setAttribute('id', `segnavia-path-fit-${String(index)}`)
  copy.setAttribute('d', data)
  // The copy carries the whole transform resolved, because its longer outline
  // would move an origin or a percentage that is read against the path's box.
  copy.style.transform = pathMatrix(path).toString()
  copy.style.transformOrigin = '0 0'
  copy.style.transformBox = 'view-box'
  copy.style.translate = 'none'
  copy.style.rotate = 'none'
  copy.style.scale = 'none'
  const definitions = document.createElementNS('http://www.w3.org/2000/svg', 'defs')
  definitions.appendChild(copy)
  svg.appendChild(definitions)
  textPath.setAttribute('href', `#segnavia-path-fit-${String(index)}`)
  textPath.setAttribute('startOffset', String(placement.offset + before))
}

export function embeddedPathTextFunctions(): string {
  return `${embedFunction('isPathText', isPathText)}
${embedFunction('isPathSlot', isPathSlot)}`
}

export function embeddedPathFitFunctions(): string {
  return `${embedFunction('isPathText', isPathText)}
${embedFunction('anchorLead', anchorLead)}
${embedFunction('pathTextRoom', pathTextRoom)}
${embedFunction('pathOverhang', pathOverhang)}
${embedFunction('continuedPathData', continuedPathData)}
${embedFunction('markedTextPath', markedTextPath)}
${embedFunction('referencedPath', referencedPath)}
${embedFunction('referenceBox', referenceBox)}
${embedFunction('lengthPair', lengthPair)}
${embedFunction('pathMatrix', pathMatrix)}
${embedFunction('pathLengthAsSet', pathLengthAsSet)}
${embedFunction('beyondPathEnd', beyondPathEnd)}
${embedFunction('continuePath', continuePath)}`
}

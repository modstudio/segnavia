/**
 * Fit for a filled slot set on an SVG path. The browser shapes and places the
 * letters; these functions measure the line against its path and, because SVG
 * hides letters past the end of a path, continue a copy of it for a line that
 * stays too long. Each function is embedded in the frame by its source text.
 */
import { embedFunction } from '@segnavia/html'

export interface PathPlacement {
  anchor: string
  rtl: boolean
  offset: number
  length: number
}
export interface Point {
  x: number
  y: number
}
export interface SlotSubject {
  /** The element whose font size governs the slot's glyphs. */
  target: Element
  onPath: boolean
  measurable: boolean
  fits: () => boolean
  truncate: () => void
  drawWhole: () => void
}

/** The length of line the path holds around its offset, as anchored. */
export function pathTextRoom({ anchor, rtl, offset, length }: PathPlacement): number {
  const forward = length - offset
  if (anchor === 'middle') return Math.max(0, 2 * Math.min(offset, forward))
  return Math.max(0, (anchor === 'end') === rtl ? forward : offset)
}

/** How far a line of this length reaches past each end of its path. */
export function pathOverhang(placement: PathPlacement, textLength: number): { before: number; after: number } {
  const { anchor, rtl, offset, length } = placement
  const lead = anchor === 'middle' ? 0.5 : (anchor === 'end') === rtl ? 0 : 1
  const from = offset - lead * textLength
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

/** The transform a textPath applies to its path: the path's own, never an ancestor's. */
export function pathMatrix(path: SVGPathElement): { a: number; b: number; c: number; d: number } {
  const css = getComputedStyle(path).transform
  if (css && css !== 'none') return new DOMMatrix(css)
  const list = path.transform.baseVal
  const set = list.numberOfItems > 0 ? list.consolidate() : null
  return set ? set.matrix : { a: 1, b: 0, c: 0, d: 1 }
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
  const transform = path.getAttribute('transform')
  if (transform !== null) copy.setAttribute('transform', transform)
  const computed = getComputedStyle(path)
  if (computed.transform && computed.transform !== 'none') {
    copy.style.transform = computed.transform
    copy.style.transformOrigin = computed.transformOrigin
  }
  const definitions = document.createElementNS('http://www.w3.org/2000/svg', 'defs')
  definitions.appendChild(copy)
  svg.appendChild(definitions)
  textPath.setAttribute('href', `#segnavia-path-fit-${String(index)}`)
  textPath.setAttribute('startOffset', String(placement.offset + before))
}

/** How an HTML slot is measured: against its own box. */
export function boxSubject(element: Element): SlotSubject {
  return {
    target: element,
    onPath: false,
    measurable: true,
    fits: () => element.scrollWidth <= element.clientWidth && element.scrollHeight <= element.clientHeight,
    truncate: () => {
      if (!(element instanceof HTMLElement)) return
      element.style.whiteSpace = 'nowrap'
      element.style.overflow = 'hidden'
      element.style.textOverflow = 'ellipsis'
    },
    drawWhole: () => {},
  }
}

export function unmeasurableSubject(element: Element): SlotSubject {
  return { target: element, onPath: true, measurable: false, fits: () => false, truncate: () => {}, drawWhole: () => {} }
}

/** How text on a path is measured: its computed length against the room on the path. */
export function pathSubject(element: Element, textPath: SVGTextPathElement, path: SVGPathElement, length: number): SlotSubject {
  const measure = () => {
    const style = getComputedStyle(textPath)
    const start = textPath.startOffset.baseVal
    const offset = start.unitType === 2 ? (start.valueInSpecifiedUnits / 100) * length : start.value
    const placement = { anchor: style.textAnchor, rtl: style.direction === 'rtl', offset, length }
    return { placement, textLength: textPath.getComputedTextLength() }
  }
  const same = getComputedStyle(element).fontSize === getComputedStyle(textPath).fontSize
  return {
    target: same ? element : textPath,
    onPath: true,
    measurable: true,
    fits: () => {
      const { placement, textLength } = measure()
      return textLength <= pathTextRoom(placement) + 0.5
    },
    truncate: () => {},
    drawWhole: () => {
      const { placement, textLength } = measure()
      continuePath(textPath, path, placement, textLength)
    },
  }
}

export function slotSubject(element: Element): SlotSubject {
  if (!isPathText(element)) return boxSubject(element)
  const textPath = markedTextPath(element)
  const path = textPath && referencedPath(textPath)
  if (!textPath || !path) return unmeasurableSubject(element)
  const length = pathLengthAsSet(path)
  return length > 0 ? pathSubject(element, textPath, path, length) : unmeasurableSubject(element)
}

export function embeddedPathTextFunctions(): string {
  return `${embedFunction('isPathText', isPathText)}
${embedFunction('isPathSlot', isPathSlot)}`
}

export function embeddedPathFitFunctions(): string {
  return `${embedFunction('isPathText', isPathText)}
${embedFunction('pathTextRoom', pathTextRoom)}
${embedFunction('pathOverhang', pathOverhang)}
${embedFunction('continuedPathData', continuedPathData)}
${embedFunction('markedTextPath', markedTextPath)}
${embedFunction('referencedPath', referencedPath)}
${embedFunction('pathMatrix', pathMatrix)}
${embedFunction('pathLengthAsSet', pathLengthAsSet)}
${embedFunction('beyondPathEnd', beyondPathEnd)}
${embedFunction('continuePath', continuePath)}
${embedFunction('boxSubject', boxSubject)}
${embedFunction('unmeasurableSubject', unmeasurableSubject)}
${embedFunction('pathSubject', pathSubject)}
${embedFunction('slotSubject', slotSubject)}`
}

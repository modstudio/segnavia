/**
 * What the slot fit measures: a box, a line on a path, or path text that has no
 * single line to measure. Each function is embedded in the frame by its source
 * text.
 */
import type { SlotLine } from '@segnavia/format'
import { embedFunction } from '@segnavia/html'
import {
  continuePath,
  embeddedPathFitFunctions,
  isPathText,
  markedTextPath,
  pathLengthAsSet,
  pathTextRoom,
  referencedPath,
} from './bridge-path-fit.ts'

export interface SlotSubject {
  /** The element whose font size governs the slot's glyphs. */
  target: Element
  /**
   * The slot is set on a path, where letters past the end are hidden. It is then
   * reported and drawn whole even when its minimum size cannot be applied.
   */
  onPath: boolean
  /** A size can be judged; when false the slot reports `unmeasured` and nothing else is asked of it. */
  measurable: boolean
  fits: () => boolean
  truncate: () => void
  drawWhole: () => void
  /** A line on a path states its final size and drawn length; a box has neither. */
  line?: () => SlotLine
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
    line: () => ({ size: Number.parseFloat(getComputedStyle(textPath).fontSize), length: textPath.getComputedTextLength() }),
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

export function embeddedSlotSubjectFunctions(): string {
  return `${embeddedPathFitFunctions()}
${embedFunction('boxSubject', boxSubject)}
${embedFunction('unmeasurableSubject', unmeasurableSubject)}
${embedFunction('pathSubject', pathSubject)}
${embedFunction('slotSubject', slotSubject)}`
}

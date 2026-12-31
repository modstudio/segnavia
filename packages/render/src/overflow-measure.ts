import { embedFunction } from '@segnavia/html'
import type { OverflowContribution } from './options.ts'

// The functions here run in the printed page: `overflowMeasurementScript` embeds them, so a tested rule is the rule the page applies.

export interface HorizontalBox {
  left: number
  right: number
}

export interface PageOverflow {
  extent: number
  clippedStart: number
  clippedEnd: number
  rightOverflow: number
  elements: OverflowContribution[]
  /** The run of `elements`, from `start` up to but not including `end`, that lies inside the container of the papers. */
  paperElements: PaperElements
}

export interface PaperElements {
  start: number
  end: number
}

/** The document facts that decide where the maxima start. */
export interface OverflowFacts {
  extent: number
  endOverflow: number
  extentClipped: boolean
  rtl: boolean
  pageWidth: number
}

/** What the walk asks of one element, so the rule runs over a document or a plain tree. */
export interface OverflowReader<Node> {
  /** Whether the element and everything in it stays out of print. */
  unprinted(node: Node): boolean
  /** Whether the element is the container of the papers. */
  holdsPapers(node: Node): boolean
  /** The element's box, or undefined when it draws none. */
  box(node: Node): HorizontalBox | undefined
  /** The box the element clips its descendants to, or undefined when it does not clip. */
  clip(node: Node): HorizontalBox | undefined
  firstChild(node: Node): Node | null
  nextSibling(node: Node): Node | null
  locator(node: Node): string
}

/** Returns the part two boxes share; its right edge is not past its left edge when they share none. */
export function intersectedBox(box: HorizontalBox, clip: HorizontalBox): HorizontalBox {
  return { left: Math.max(box.left, clip.left), right: Math.min(box.right, clip.right) }
}

export function horizontalOverflow(
  box: HorizontalBox,
  clip: HorizontalBox,
  pageWidth: number,
  rtl: boolean,
): { clippedStart: number; clippedEnd: number; rightOverflow: number } {
  const visible = intersectedBox(box, clip)
  return {
    clippedStart: Math.max(0, rtl ? box.right - pageWidth : -box.left),
    clippedEnd: Math.max(0, rtl ? -box.left : box.right - pageWidth),
    rightOverflow: visible.right > visible.left ? Math.max(0, visible.right - pageWidth) : 0,
  }
}

/** Walks a tree in document order, carrying the intersection of every ancestor's clip box down to each element. */
export function aggregatedOverflow<Node>(root: Node, reader: OverflowReader<Node>, facts: OverflowFacts): PageOverflow {
  const total: PageOverflow = {
    extent: facts.extent,
    clippedStart: 0,
    clippedEnd: facts.endOverflow,
    rightOverflow: facts.rtl || facts.extentClipped ? 0 : facts.endOverflow,
    elements: [],
    paperElements: { start: 0, end: 0 },
  }
  const measure = (node: Node, clip: HorizontalBox): void => {
    const box = reader.box(node)
    if (!box) return
    const overflow = horizontalOverflow(box, clip, facts.pageWidth, facts.rtl)
    total.clippedStart = Math.max(total.clippedStart, overflow.clippedStart)
    total.clippedEnd = Math.max(total.clippedEnd, overflow.clippedEnd)
    total.rightOverflow = Math.max(total.rightOverflow, overflow.rightOverflow)
    if ((overflow.clippedStart > 0 || overflow.clippedEnd > 0) && total.elements.length < 20)
      total.elements.push({ locator: reader.locator(node), clippedStart: overflow.clippedStart, clippedEnd: overflow.clippedEnd })
  }
  const visit = (node: Node, clip: HorizontalBox): void => {
    if (reader.unprinted(node)) return
    measure(node, clip)
    const start = total.elements.length
    visitChildren(node, clip)
    if (reader.holdsPapers(node)) total.paperElements = { start, end: total.elements.length }
  }
  const visitChildren = (node: Node, clip: HorizontalBox): void => {
    let child = reader.firstChild(node)
    if (child === null) return
    const own = reader.clip(node)
    const inner = own ? intersectedBox(clip, own) : clip
    while (child !== null) {
      visit(child, inner)
      child = reader.nextSibling(child)
    }
  }
  visit(root, { left: Number.NEGATIVE_INFINITY, right: Number.POSITIVE_INFINITY })
  return total
}

function clipsContent(style: CSSStyleDeclaration): boolean {
  const contain = style.contain.split(/\s+/)
  return (
    style.overflowX !== 'visible' ||
    contain.includes('paint') ||
    contain.includes('strict') ||
    contain.includes('content') ||
    style.clipPath !== 'none' ||
    style.clip !== 'auto'
  )
}

function elementLocator(element: Element): string {
  if (element.id) return `#${CSS.escape(element.id)}`
  const parts: string[] = []
  let current: Element | null = element
  while (current && current !== document.documentElement && parts.length < 3) {
    const classes = [...current.classList]
      .slice(0, 2)
      .map((name) => `.${CSS.escape(name)}`)
      .join('')
    parts.unshift(`${current.localName}${classes}`)
    current = current.parentElement
  }
  return parts.join(' > ')
}

function overflowClipBox(style: CSSStyleDeclaration, box: HorizontalBox, padding: HorizontalBox, scale: number): HorizontalBox {
  let { left, right } = padding
  const values = style.overflowClipMargin.split(/\s+/)
  const reference = values.find((value) => value === 'content-box' || value === 'border-box' || value === 'padding-box')
  if (reference === 'border-box') {
    left = box.left
    right = box.right
  } else if (reference === 'content-box') {
    left += Number.parseFloat(style.paddingLeft) * scale
    right -= Number.parseFloat(style.paddingRight) * scale
  }
  const margin = values.map(Number.parseFloat).find(Number.isFinite) ?? 0
  return { left: left - margin * scale, right: right + margin * scale }
}

function elementClipBox(element: Element, style: CSSStyleDeclaration): HorizontalBox {
  const box = element.getBoundingClientRect()
  const scale = element instanceof HTMLElement && element.offsetWidth > 0 ? box.width / element.offsetWidth : 1
  const legacy = /^rect\((?:([^, ]+)[, ]+)(?:([^, ]+)[, ]+)(?:([^, ]+)[, ]+)([^, )]+)\)$/.exec(style.clip)
  if (legacy) {
    const length = (value: string | undefined, fallback: number): number =>
      value && value !== 'auto' ? Number.parseFloat(value) * scale : fallback
    return { left: box.left + length(legacy[4], 0), right: box.left + length(legacy[2], box.width) }
  }
  const left = box.left + element.clientLeft * scale
  const padding = { left, right: left + element.clientWidth * scale }
  return style.overflowX === 'clip' ? overflowClipBox(style, box, padding, scale) : padding
}

function documentOverflow(pageWidth: number): PageOverflow {
  const root = document.documentElement
  const extent = Math.max(root.scrollWidth, document.body.scrollWidth)
  const reader: OverflowReader<Element> = {
    unprinted: (element) => element.hasAttribute('data-segnavia-galley-source'),
    holdsPapers: (element) => element.hasAttribute('data-segnavia-pages'),
    box: (element) => (element.getClientRects().length > 0 ? element.getBoundingClientRect() : undefined),
    clip: (element) => {
      const style = getComputedStyle(element)
      return clipsContent(style) ? elementClipBox(element, style) : undefined
    },
    firstChild: (element) => element.firstElementChild,
    nextSibling: (element) => element.nextElementSibling,
    locator: elementLocator,
  }
  return aggregatedOverflow(root, reader, {
    extent,
    endOverflow: Math.max(0, extent - root.clientWidth),
    extentClipped: [root, document.body].some((element) => clipsContent(getComputedStyle(element))),
    rtl: getComputedStyle(root).direction === 'rtl',
    pageWidth,
  })
}

/** Builds the expression a print tab evaluates to its aggregated overflow at one page width. */
export function overflowMeasurementScript(pageWidth: number): string {
  return `(function(){
${embedFunction('intersectedBox', intersectedBox)}
${embedFunction('horizontalOverflow', horizontalOverflow)}
${embedFunction('aggregatedOverflow', aggregatedOverflow)}
${embedFunction('clipsContent', clipsContent)}
${embedFunction('elementLocator', elementLocator)}
${embedFunction('overflowClipBox', overflowClipBox)}
${embedFunction('elementClipBox', elementClipBox)}
${embedFunction('documentOverflow', documentOverflow)}
return documentOverflow(${JSON.stringify(pageWidth)});
})()`
}

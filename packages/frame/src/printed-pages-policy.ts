export interface PaperExtent {
  page: number
  start: number
  end: number
}

export interface PrintedPagesWindow {
  compose: number[]
  keep: number[]
}

export interface PrintedPagesHostBox {
  top: number
  scrollTop: number
  clientHeight: number
  scrollHeight: number
}

export interface PrintedPagesVisibleBox {
  top: number
  bottom: number
}

export type PrintedPagesGoverningBox = 'own' | 'band'

export function printedPagesGoverningBox(facts: {
  hostScrolls: boolean
  clientHeight: number
  grownClientHeight: number
}): PrintedPagesGoverningBox {
  return facts.hostScrolls || facts.grownClientHeight <= facts.clientHeight + 0.5 ? 'own' : 'band'
}

export function printedPagesBlockCap(facts: {
  clientHeight: number
  grownClientHeight: number
  sentinel: number
  padding: number
}): number | undefined {
  return facts.grownClientHeight < facts.clientHeight + facts.sentinel - 0.5
    ? Math.max(0, facts.grownClientHeight - facts.padding)
    : undefined
}

export function printedPagesVisibleBand(
  governingBox: PrintedPagesGoverningBox,
  host: PrintedPagesHostBox,
  scroller: PrintedPagesVisibleBox,
): { scroll: number; viewport: number } {
  if (governingBox === 'own') return { scroll: host.scrollTop, viewport: host.clientHeight }
  return { scroll: scroller.top - host.top + host.scrollTop, viewport: scroller.bottom - scroller.top }
}

export function printedPagesFitBlock(bandHeight: number, maxBlockSize: number | undefined): number {
  return maxBlockSize === undefined ? bandHeight : Math.min(bandHeight, maxBlockSize)
}

export function printedPagesScrollDelta(targetTop: number, bandTop: number, scrollPaddingStart: number): number {
  return targetTop - bandTop - scrollPaddingStart
}

export function printedPagesWindow(
  papers: readonly PaperExtent[],
  scroll: number,
  viewport: number,
  composeMargin: number,
  keepMargin: number,
): PrintedPagesWindow {
  const within = (paper: PaperExtent, margin: number) => paper.end >= scroll - margin && paper.start <= scroll + viewport + margin
  const visible = papers.filter((paper) => within(paper, 0)).map((paper) => paper.page)
  const visiblePages = new Set(visible)
  const compose = visible.concat(
    papers.filter((paper) => !visiblePages.has(paper.page) && within(paper, composeMargin)).map((paper) => paper.page),
  )
  const composing = new Set(compose)
  return {
    compose,
    keep: papers.filter((paper) => composing.has(paper.page) || within(paper, keepMargin)).map((paper) => paper.page),
  }
}

export interface PrintedSpread {
  inlineStart?: number
  inlineEnd?: number
}

export function printedPageSpreads(pageCount: number): PrintedSpread[] {
  if (pageCount < 1) return []
  const spreads: PrintedSpread[] = [{ inlineEnd: 1 }]
  for (let page = 2; page <= pageCount; page += 2) {
    spreads.push({ inlineStart: page, inlineEnd: page + 1 <= pageCount ? page + 1 : undefined })
  }
  return spreads
}

export const PRINTED_PAGES_LAYOUTS = ['single', 'facing'] as const
export type PrintedPagesLayout = (typeof PRINTED_PAGES_LAYOUTS)[number]
export const PRINTED_PAGES_FITS = ['width', 'page', 'none'] as const
export type PrintedPagesFit = (typeof PRINTED_PAGES_FITS)[number]

export function printedPagesOption<const Values extends readonly string[]>(value: string, values: Values, name: string): Values[number] {
  if (!values.includes(value)) throw new RangeError(`${name} must be ${values.map((item) => `'${item}'`).join(' or ')}.`)
  return value
}

export function printedPagesScale(
  fit: PrintedPagesFit,
  content: { inline: number; block: number },
  available: { inline: number; block: number },
  zoom: number,
): number {
  const fitted =
    fit === 'none'
      ? 1
      : fit === 'width'
        ? available.inline / content.inline
        : Math.min(available.inline / content.inline, available.block / content.block)
  return fitted * zoom
}

export function currentPrintedPage(papers: readonly PaperExtent[], readingLine: number): number | undefined {
  const containing = papers.find((paper) => paper.start <= readingLine && paper.end > readingLine)
  if (containing) return containing.page
  return papers.find((paper) => paper.start >= readingLine)?.page ?? papers.at(-1)?.page
}

export function shouldReusePrintedPageSrcdoc(shown: string | undefined, next: string): boolean {
  return shown === next
}

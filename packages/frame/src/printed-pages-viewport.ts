import { type PrintedPaperState, printedPaperExtents } from './printed-pages-dom.ts'
import {
  currentPrintedPage,
  type PaperExtent,
  type PrintedPagesGoverningBox,
  type PrintedPagesVisibleBox,
  printedPagesBlockCap,
  printedPagesFitBlock,
  printedPagesGoverningBox,
  printedPagesScrollDelta,
  printedPagesVisibleBand,
} from './printed-pages-policy.ts'

const SCROLLABLE = /^(auto|scroll|overlay)$/

function scrollingAncestor(host: HTMLElement): HTMLElement | undefined {
  const parent = (node: Element): Element | null => {
    const root = node.getRootNode()
    return node.parentElement ?? (root instanceof ShadowRoot ? root.host : null)
  }
  for (let ancestor = parent(host); ancestor; ancestor = parent(ancestor)) {
    if (ancestor instanceof HTMLElement && SCROLLABLE.test(getComputedStyle(ancestor).overflowY)) return ancestor
  }
  return undefined
}

function visibleBox(scroller: HTMLElement | undefined): PrintedPagesVisibleBox {
  if (!scroller) return { top: 0, bottom: window.innerHeight }
  const box = scroller.getBoundingClientRect()
  const contentTop = box.top + scroller.clientTop
  const top = Math.max(0, contentTop)
  return { top, bottom: Math.max(top, Math.min(window.innerHeight, contentTop + scroller.clientHeight)) }
}

export class PrintedPagesViewport {
  private readonly host: HTMLElement
  private readonly scrolled: () => void
  private readonly geometryChanged: () => void
  private readonly resize = new ResizeObserver(() => {
    this.geometryChanged()
  })
  private scroller: HTMLElement | undefined
  // Refit refreshes this after every geometry change. Scroll paths use that
  // measurement because probing content growth on every scroll would force layout.
  private governingBox: PrintedPagesGoverningBox = 'own'
  private blockCap: number | undefined

  constructor(host: HTMLElement, scrolled: () => void, geometryChanged: () => void) {
    this.host = host
    this.scrolled = scrolled
    this.geometryChanged = geometryChanged
  }

  connect(): void {
    this.scroller = scrollingAncestor(this.host)
    this.host.addEventListener('scroll', this.scrolled, { passive: true })
    this.scroller?.addEventListener('scroll', this.scrolled, { passive: true })
    if (this.scroller) this.resize.observe(this.scroller)
    window.addEventListener('scroll', this.scrolled, { passive: true })
    window.addEventListener('resize', this.geometryChanged, { passive: true })
  }

  disconnect(): void {
    this.host.removeEventListener('scroll', this.scrolled)
    this.scroller?.removeEventListener('scroll', this.scrolled)
    this.resize.disconnect()
    window.removeEventListener('scroll', this.scrolled)
    window.removeEventListener('resize', this.geometryChanged)
    this.scroller = undefined
  }

  governs(): PrintedPagesGoverningBox {
    const { clientHeight, padding } = this.blockMetrics()
    const hostScrolls = this.host.scrollHeight > clientHeight
    const sentinelSize = clientHeight + 2 * window.innerHeight + 1000
    const sentinel = document.createElement('div')
    sentinel.style.cssText = 'display:block;inline-size:0;margin:0;padding:0;border:0;visibility:hidden'
    sentinel.style.blockSize = `${sentinelSize.toString()}px`
    const scroll = { host: this.host.scrollTop, ancestor: this.scroller?.scrollTop, windowX: window.scrollX, windowY: window.scrollY }
    this.host.append(sentinel)
    const grownClientHeight = this.host.clientHeight
    sentinel.remove()
    this.host.scrollTop = scroll.host
    if (this.scroller && scroll.ancestor !== undefined) this.scroller.scrollTop = scroll.ancestor
    window.scrollTo(scroll.windowX, scroll.windowY)
    this.governingBox = printedPagesGoverningBox({ hostScrolls, clientHeight, grownClientHeight })
    this.blockCap =
      this.governingBox === 'band' ? printedPagesBlockCap({ clientHeight, grownClientHeight, sentinel: sentinelSize, padding }) : undefined
    return this.governingBox
  }

  band(): { scroll: number; viewport: number } {
    const box = this.host.getBoundingClientRect()
    return printedPagesVisibleBand(
      this.governingBox,
      {
        top: box.top,
        scrollTop: this.host.scrollTop,
        clientHeight: this.host.clientHeight,
        scrollHeight: this.host.scrollHeight,
      },
      visibleBox(this.scroller),
    )
  }

  bandHeight(): number {
    return this.band().viewport
  }

  fitBlock(): number {
    this.governs()
    if (this.governingBox === 'own') return this.host.clientHeight
    return printedPagesFitBlock(this.bandHeight(), this.blockCap)
  }

  scrollToElement(element: HTMLElement | undefined): number | undefined {
    if (!element) return undefined
    if (this.governingBox === 'own') {
      this.host.scrollTo({ top: element.offsetTop })
      return element.offsetTop
    }
    const box = visibleBox(this.scroller)
    const scrollPaddingStart = Number.parseFloat(getComputedStyle(this.scroller ?? document.documentElement).scrollPaddingBlockStart) || 0
    const delta = printedPagesScrollDelta(element.getBoundingClientRect().top, box.top, scrollPaddingStart)
    const expected = this.band().scroll + delta
    if (this.scroller) this.scroller.scrollBy({ top: delta })
    else window.scrollBy({ top: delta })
    return expected
  }

  extents(papers: Iterable<PrintedPaperState>): PaperExtent[] {
    return printedPaperExtents(this.host, papers)
  }
  current(papers: Iterable<PrintedPaperState>): number | undefined {
    return currentPrintedPage(this.extents(papers), this.band().scroll)
  }

  private blockMetrics(): { clientHeight: number; padding: number } {
    const style = getComputedStyle(this.host)
    const padding = (Number.parseFloat(style.paddingBlockStart) || 0) + (Number.parseFloat(style.paddingBlockEnd) || 0)
    return { clientHeight: this.host.clientHeight, padding }
  }
}

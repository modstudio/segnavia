import { type PrintedPaperState, printedPaperExtents } from './printed-pages-dom.ts'
import { currentPrintedPage, type PaperExtent, type PrintedPagesVisibleBox, printedPagesVisibleBand } from './printed-pages-policy.ts'

const SCROLLABLE = /^(auto|scroll|overlay)$/

function scrollingAncestor(host: HTMLElement): HTMLElement | undefined {
  for (let ancestor = host.parentElement; ancestor; ancestor = ancestor.parentElement) {
    const style = getComputedStyle(ancestor)
    if (SCROLLABLE.test(style.overflowY)) return ancestor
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
  private readonly changed: () => void
  private scroller: HTMLElement | undefined

  constructor(host: HTMLElement, changed: () => void) {
    this.host = host
    this.changed = changed
  }

  connect(): void {
    this.scroller = scrollingAncestor(this.host)
    this.host.addEventListener('scroll', this.changed, { passive: true })
    this.scroller?.addEventListener('scroll', this.changed, { passive: true })
    window.addEventListener('scroll', this.changed, { passive: true })
    window.addEventListener('resize', this.changed, { passive: true })
  }

  disconnect(): void {
    this.host.removeEventListener('scroll', this.changed)
    this.scroller?.removeEventListener('scroll', this.changed)
    window.removeEventListener('scroll', this.changed)
    window.removeEventListener('resize', this.changed)
    this.scroller = undefined
  }

  band(): { scroll: number; viewport: number } {
    const box = this.host.getBoundingClientRect()
    return printedPagesVisibleBand(
      {
        top: box.top,
        scrollTop: this.host.scrollTop,
        clientHeight: this.host.clientHeight,
        scrollHeight: this.host.scrollHeight,
      },
      visibleBox(this.scroller),
    )
  }

  extents(papers: Iterable<PrintedPaperState>): PaperExtent[] {
    return printedPaperExtents(this.host, papers)
  }
  current(papers: Iterable<PrintedPaperState>): number | undefined {
    return currentPrintedPage(this.extents(papers), this.band().scroll)
  }
}

import { type PrintedPaperState, printedPaperExtents } from './printed-pages-dom.ts'
import { type PaperExtent, printedPagesVisibleBand } from './printed-pages-policy.ts'

const SCROLLABLE = /^(auto|scroll|overlay)$/

function scrollingAncestor(host: HTMLElement): HTMLElement | undefined {
  for (let ancestor = host.parentElement; ancestor; ancestor = ancestor.parentElement) {
    const style = getComputedStyle(ancestor)
    if (SCROLLABLE.test(style.overflowY)) return ancestor
  }
  return undefined
}

function visibleBox(scroller: HTMLElement | undefined): { top: number; bottom: number } {
  if (!scroller) return { top: 0, bottom: window.innerHeight }
  const box = scroller.getBoundingClientRect()
  const contentTop = box.top + scroller.clientTop
  return { top: Math.max(0, contentTop), bottom: Math.min(window.innerHeight, contentTop + scroller.clientHeight) }
}

export class PrintedPagesViewport {
  private readonly host: HTMLElement
  private readonly changed: () => void
  private scroller: HTMLElement | undefined
  private timer: number | undefined
  private pages: number[] = []
  private compose: ((page: number) => void) | undefined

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
    this.cancelCompose()
  }

  band(): { scroll: number; viewport: number } {
    const box = this.host.getBoundingClientRect()
    return printedPagesVisibleBand(
      {
        top: box.top,
        bottom: box.bottom,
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

  composeInTasks(pages: number[], compose: ((page: number) => void) | undefined): void {
    this.pages = pages
    this.compose = compose
    if (this.timer === undefined && this.pages.length) this.timer = window.setTimeout(this.composeNext)
  }

  cancelCompose(): void {
    if (this.timer !== undefined) window.clearTimeout(this.timer)
    this.timer = undefined
    this.pages = []
    this.compose = undefined
  }

  private readonly composeNext = () => {
    this.timer = undefined
    const page = this.pages.shift()
    if (page === undefined) return
    this.compose?.(page)
    if (this.pages.length) this.timer = window.setTimeout(this.composeNext)
  }
}

export interface PrintedPagesComposeClock {
  set(callback: () => void): number
  clear(timer: number): void
}

const browserClock: PrintedPagesComposeClock = {
  set: (callback) => window.setTimeout(callback),
  clear: (timer) => {
    window.clearTimeout(timer)
  },
}

export class PrintedPagesComposeTasks {
  private timer: number | undefined
  private pages: number[] = []
  private compose: ((page: number) => void) | undefined
  private readonly clock: PrintedPagesComposeClock

  constructor(clock: PrintedPagesComposeClock = browserClock) {
    this.clock = clock
  }

  schedule(pages: number[], compose: ((page: number) => void) | undefined): void {
    this.pages = pages
    this.compose = compose
    if (this.timer === undefined && this.pages.length) this.timer = this.clock.set(this.composeNext)
  }

  cancel(): void {
    if (this.timer !== undefined) this.clock.clear(this.timer)
    this.timer = undefined
    this.pages = []
    this.compose = undefined
  }

  private readonly composeNext = () => {
    this.timer = undefined
    const page = this.pages.shift()
    if (page === undefined) return
    this.compose?.(page)
    if (this.pages.length) this.timer = this.clock.set(this.composeNext)
  }
}

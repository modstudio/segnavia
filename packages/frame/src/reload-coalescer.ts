export interface ReloadClock {
  set(callback: () => void, delay: number): unknown
  clear(timer: unknown): void
}

export class ReloadCoalescer {
  private timer: unknown
  private readonly clock: ReloadClock
  private readonly run: () => void

  constructor(clock: ReloadClock, run: () => void) {
    this.clock = clock
    this.run = run
  }

  schedule(delay: number): void {
    if (this.timer !== undefined) this.clock.clear(this.timer)
    this.timer = this.clock.set(() => {
      this.timer = undefined
      this.run()
    }, delay)
  }

  cancel(): void {
    if (this.timer !== undefined) this.clock.clear(this.timer)
    this.timer = undefined
  }
}

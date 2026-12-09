import { MESSAGE } from './bridge.ts'
import type { FramePool } from './frame-pool.ts'

export class StageAuthoringFrame {
  private waiters = new Map<string, Set<{ resolve: () => void; reject: (reason: unknown) => void }>>()
  private readyFrames = new WeakSet<HTMLIFrameElement>()

  private pool: Pick<FramePool, 'activeFrame' | 'frameForSlide' | 'frames' | 'hasAuthoringFrame'>

  constructor(pool: Pick<FramePool, 'activeFrame' | 'frameForSlide' | 'frames' | 'hasAuthoringFrame'>) {
    this.pool = pool
  }

  ready(slideId: string): Promise<void> {
    const frame = this.pool.frameForSlide(slideId)
    if (frame && this.readyFrames.has(frame)) return Promise.resolve()
    return new Promise((resolve, reject) => {
      const waiters = this.waiters.get(slideId) ?? new Set()
      waiters.add({ resolve, reject })
      this.waiters.set(slideId, waiters)
    })
  }

  has(slideId: string): boolean {
    return this.pool.hasAuthoringFrame(slideId)
  }

  markReady(slideId: string) {
    const frame = this.pool.frameForSlide(slideId)
    if (frame) this.readyFrames.add(frame)
    for (const waiter of this.waiters.get(slideId) ?? []) waiter.resolve()
    this.waiters.delete(slideId)
  }

  refuse(slideId: string, cause: unknown) {
    for (const waiter of this.waiters.get(slideId) ?? []) waiter.reject(cause)
    this.waiters.delete(slideId)
  }

  freeze(slideId: string, atMs: number) {
    this.frame(slideId)?.contentWindow?.postMessage({ type: MESSAGE.freeze, atMs }, '*')
  }

  release(slideId: string) {
    this.frame(slideId)?.contentWindow?.postMessage({ type: MESSAGE.release }, '*')
  }

  inspect() {
    this.pool.activeFrame()?.contentWindow?.postMessage({ type: MESSAGE.inspect }, '*')
  }

  private frame(slideId: string): HTMLIFrameElement | undefined {
    return this.pool.frames().find((candidate) => candidate.closest<HTMLElement>('.segnavia-stage__canvas')?.dataset.slideId === slideId)
  }
}

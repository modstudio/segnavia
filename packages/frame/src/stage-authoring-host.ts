import { AsOfElement } from './as-of-element.ts'
import type { StageAuthoringFrame } from './stage-authoring-frame.ts'

export abstract class StageAuthoringHost extends AsOfElement {
  protected abstract authoringFrame: StageAuthoringFrame

  freezeAuthoringFrame(slideId: string, atMs: number) {
    this.authoringFrame.freeze(slideId, atMs)
  }

  authoringFrameReady(slideId: string): Promise<void> {
    return this.authoringFrame.ready(slideId)
  }

  hasAuthoringFrame(slideId: string): boolean {
    return this.authoringFrame.has(slideId)
  }

  releaseAuthoringFrame(slideId: string) {
    this.authoringFrame.release(slideId)
  }

  requestAuthoringAnimationReport() {
    this.authoringFrame.inspect()
  }
}

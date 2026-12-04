import { animationMessage } from './bridge.ts'

export interface StageAnimationReport {
  slideId: string
  animated: boolean
  lengthMs: number | null
}

export function stageAuthoringAnimationMessage(frames: Iterable<HTMLIFrameElement>, event: MessageEvent): StageAnimationReport | null {
  for (const frame of frames) {
    const report = animationMessage(event, frame)
    const slideId = frame.closest<HTMLElement>('.segnavia-stage__canvas')?.dataset.slideId
    if (report && slideId) return { slideId, animated: report.animated, lengthMs: report.lengthMs }
  }
  return null
}

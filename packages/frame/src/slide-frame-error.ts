import { Refusal } from '@segnavia/format'
import { causeMessage, nestedRefusals } from './deck-refusal.ts'

export class SlideFrameError extends Refusal {
  readonly slideId: string
  readonly index: number

  constructor(slideId: string, index: number, cause: unknown) {
    super(
      'slide-frame',
      `The frame for slide "${slideId}" could not be established. New content for the slide clears this refusal. ${causeMessage(cause)}`,
      {
        subject: slideId,
        cause,
        refusals: nestedRefusals(cause),
      },
    )
    this.slideId = slideId
    this.index = index
    this.name = 'SlideFrameError'
  }
}

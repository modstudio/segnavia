import type { FontFailure } from '@segnavia/format'
import { MESSAGE, messageFrom } from './bridge.ts'
import type { DeckController } from './controller.ts'
import type { FramePool } from './frame-pool.ts'
import { LAYOUT_FRAME_ATTRIBUTE } from './layout.ts'
import { dispatchLinkFollow, sourceFrame } from './link-follow.ts'
import type { PreparedSlots } from './slot-render.ts'
import { dispatchSoundPlay } from './sound-play.ts'
import { surfacePreflightFor } from './surface-preflight.ts'

/** Merges one slide's fit report; a slide the deck no longer holds has states but no place for lines. */
function mergeSlideFit(
  slots: PreparedSlots | undefined,
  slides: readonly { id: string }[] | undefined,
  slideId: string | undefined,
  message: { fit: Parameters<PreparedSlots['mergeFit']>[0]; lines: Parameters<PreparedSlots['mergeFit']>[1] },
): void {
  const found = slides?.findIndex((slide) => slide.id === slideId) ?? -1
  if (found < 0) slots?.mergeFit(message.fit)
  else slots?.mergeFit(message.fit, message.lines, found)
}

export function handleStageMessage(
  target: HTMLElement,
  pool: Pick<FramePool, 'frames' | 'markReady' | 'activeFrame' | 'slideIdFor' | 'contentFor'>,
  resolvedSlots: PreparedSlots | undefined,
  controller: DeckController | null,
  refuse: (slideId: string, cause: unknown) => void,
  ready: (slideId: string) => void,
  event: MessageEvent,
  reportFontFailures: (failures: FontFailure[]) => void = () => {},
) {
  const message = messageFrom(event, pool.frames(), surfacePreflightFor(target).resolvedProfile())
  const content = pool.contentFor(event.source)
  dispatchSoundPlay(target, message, content?.kind === 'html' ? content.sounds : undefined)
  dispatchLinkFollow(target, message, sourceFrame(event, pool.frames()), controller)
  if (message?.type === MESSAGE.fontFailures && message.failures) reportFontFailures(message.failures)
  if (message?.type === MESSAGE.preflight && message.report && surfacePreflightFor(target).enabled) {
    const slideId = pool.slideIdFor(event.source)
    if (slideId) surfacePreflightFor(target).receive(slideId, message.report)
  }
  if (message?.type === MESSAGE.ready) {
    const slideId = pool.slideIdFor(event.source)
    pool.markReady(event.source)
    if (slideId) ready(slideId)
  }
  const failedFrame =
    message?.type === MESSAGE.composeFailure && message.text
      ? pool.frames().find((frame) => frame.contentWindow === event.source)
      : undefined
  if (failedFrame?.hasAttribute(LAYOUT_FRAME_ATTRIBUTE)) {
    const slideId = pool.slideIdFor(event.source)
    if (slideId) refuse(slideId, new Error(message?.text ?? ''))
  }
  if (message?.type === MESSAGE.slotFit && message.slots) {
    const slideId = pool.slideIdFor(event.source)
    mergeSlideFit(resolvedSlots, controller?.state.deck?.slides, slideId, { fit: message.slots, lines: message.lines })
  }
  if (message?.type === MESSAGE.key && message.key && event.source === pool.activeFrame()?.contentWindow) controller?.key(message.key)
}

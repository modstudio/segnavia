import type { Deck, Device, PixelSize } from '@segnavia/format'
import type { DeckTimeline } from '@segnavia/frame/timeline'
import type { Page as Tab } from 'playwright-core'
import { RenderRefusedError } from './errors.ts'
import { videoDeck, videoFrameAt, videoFrameCount } from './video-frames.ts'

interface VideoPlayer extends HTMLElement {
  controller: { loadDeckValue(deck: Deck): Promise<void>; seek(ms: number): Promise<void>; state: { slide: { id: string } | null } }
  authoringFrameReady(slideId: string): Promise<void>
  freezeAuthoringFrame(slideId: string, atMs: number): void
}

export function videoTabHtml(captions: boolean, device: Device): string {
  return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}segnavia-player{display:block;width:100%;height:100%}</style></head><body><segnavia-player id="video-player" controls="overlay" fit="height" devices="desktop tablet phone" device="${device}" captions="${captions ? 'on' : 'off'}" presentation="off" hash="off"></segnavia-player></body></html>`
}

export async function prepareVideoTab(tab: Tab, playerScript: string, deck: Deck, size: PixelSize, untimedHoldMs: number): Promise<void> {
  await tab.addScriptTag({ content: playerScript, type: 'module' })
  const timedDeck = videoDeck(deck, untimedHoldMs)
  await tab.evaluate(
    async ({ deck, size }) => {
      await customElements.whenDefined('segnavia-player')
      const player = document.getElementById('video-player') as VideoPlayer
      const root = player.shadowRoot
      const stage = root?.querySelector('segnavia-stage') as (HTMLElement & { bridgeForHost: boolean; renderSize: PixelSize }) | null
      if (!stage || !root) throw new Error('The built player did not create its stage; rebuild @segnavia/frame to clear this refusal.')
      stage.bridgeForHost = true
      stage.renderSize = size
      ;(root.querySelector('.screen') as HTMLElement | null)?.style.setProperty('--ratio', String(size.width / size.height))
      const silentDeck = {
        ...deck,
        size,
        slides: deck.slides.map((slide) =>
          slide.narration && slide.narration.kind !== 'text' ? { ...slide, narration: { ...slide.narration, audio: null } } : slide,
        ),
      }
      await player.controller.loadDeckValue(silentDeck)
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    },
    { deck: timedDeck, size },
  )
}

export async function captureVideoFrames(
  tab: Tab,
  timeline: DeckTimeline,
  fps: number,
  write: (bytes: Uint8Array) => Promise<void>,
  progress?: (frames: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  const total = videoFrameCount(timeline.totalMs, fps)
  for (let completed = 0; completed < total; completed++) {
    if (signal?.aborted) throw new RenderRefusedError('deckVideo was aborted; retry with a signal that remains active to clear this refusal.')
    const frame = videoFrameAt(timeline, fps, completed)
    await tab.evaluate(async (frame) => {
      const player = document.getElementById('video-player') as VideoPlayer
      await player.controller.seek(frame.timeMs)
      const slideId = player.controller.state.slide?.id
      if (slideId) {
        await player.authoringFrameReady(slideId)
        player.freezeAuthoringFrame(slideId, frame.slideLocalMs)
      }
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    }, frame)
    await write(await tab.screenshot({ type: 'png' }))
    progress?.(completed + 1)
  }
}

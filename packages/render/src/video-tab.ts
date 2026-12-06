import type { Deck, Device, FontFailure, MeasuredSize, PixelSize } from '@segnavia/format'
import type { DeckTimeline } from '@segnavia/frame/timeline'
import type { Page as Tab } from 'playwright-core'
import { RenderRefusedError } from './errors.ts'
import { videoDeck, videoFrameAt, videoFrameCount } from './video-frames.ts'

interface VideoPlayer extends HTMLElement {
  controller: { loadDeckValue(deck: Deck): Promise<void>; seek(ms: number): Promise<void>; state: { slide: { id: string } | null } }
  authoringFrameReady(slideId: string): Promise<void>
  freezeAuthoringFrame(slideId: string, atMs: number): void
  css: string
}

interface VideoStage extends HTMLElement {
  hasAuthoringFrame(slideId: string): boolean
}

interface VideoWindow extends Window {
  __segnaviaVideoFontFailures?: FontFailure[]
}

const VIDEO_PLAYER_CSS = `:host{min-block-size:0;border-radius:0;background:transparent}
.player,.body,.screen,segnavia-stage{position:absolute!important;inset:0;inline-size:auto!important;block-size:auto!important}
.player{display:block!important}
.screen{display:block!important;padding:0!important}
.fit-reserve{--segnavia-fit-reserve:0px!important}
segnavia-stage{border-radius:0;box-shadow:none}
.bar,.sound-bar,.below,segnavia-notes,segnavia-rail{display:none!important}
segnavia-caption{position:absolute!important;z-index:1;grid-area:auto!important;inset:auto 0 0!important;padding-block-end:10px}`

export function videoTabHtml(captions: boolean, device: Device, theme?: 'light' | 'dark'): string {
  return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}segnavia-player{display:block;width:100%;height:100%}</style></head><body><segnavia-player id="video-player" controls="overlay" fit="height" devices="desktop tablet phone" device="${device}" captions="${captions ? 'on' : 'off'}"${theme ? ` theme="${theme}"` : ''} presentation="off" hash="off"></segnavia-player></body></html>`
}

export async function prepareVideoTab(
  tab: Tab,
  playerScript: string,
  deck: Deck,
  size: MeasuredSize,
  untimedHoldMs: number,
  css = '',
  fontCss = '',
  playerStyle: Record<string, string> = {},
): Promise<void> {
  await tab.evaluate(() => {
    const videoWindow = window as VideoWindow
    videoWindow.__segnaviaVideoFontFailures = []
    window.addEventListener('fontfailure', (event) => {
      const failures = (event as CustomEvent<{ failures?: FontFailure[] }>).detail?.failures
      if (failures) videoWindow.__segnaviaVideoFontFailures?.push(...failures)
    })
  })
  await tab.evaluate((playerStyle) => {
    const player = document.getElementById('video-player') as HTMLElement
    for (const [name, value] of Object.entries(playerStyle)) player.style.setProperty(name, value)
  }, playerStyle)
  await tab.addScriptTag({ content: playerScript, type: 'module' })
  const timedDeck = videoDeck(deck, untimedHoldMs)
  await tab.evaluate(
    async ({ deck, size, playerCss, fontCss, videoCss }) => {
      await customElements.whenDefined('segnavia-player')
      const player = document.getElementById('video-player') as VideoPlayer
      const root = player.shadowRoot
      const stage = root?.querySelector('segnavia-stage') as (HTMLElement & { bridgeForHost: boolean; renderSize: MeasuredSize }) | null
      if (!stage || !root) throw new Error('The built player did not create its stage; rebuild @segnavia/frame to clear this refusal.')
      const style = document.createElement('style')
      style.textContent = videoCss
      root.append(style)
      ;(root.querySelector('.fit-reserve') as HTMLElement | null)?.style.setProperty('block-size', '0px', 'important')
      const fonts = document.createElement('style')
      fonts.textContent = fontCss
      document.head.append(fonts)
      player.css = playerCss
      stage.bridgeForHost = true
      stage.renderSize = size
      ;(root.querySelector('.screen') as HTMLElement | null)?.style.setProperty('--ratio', String(size.width / size.height))
      const silentDeck = {
        ...deck,
        size: { width: Math.max(1, Math.round(size.width)), height: Math.max(1, Math.round(size.height)) },
        slides: deck.slides.map((slide) =>
          slide.narration && slide.narration.kind !== 'text' ? { ...slide, narration: { ...slide.narration, audio: null } } : slide,
        ),
      }
      await player.controller.loadDeckValue(silentDeck)
      await document.fonts.ready
      window.dispatchEvent(new Event('resize'))
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    },
    { deck: timedDeck, size, playerCss: css, fontCss, videoCss: VIDEO_PLAYER_CSS },
  )
}

export async function reportVideoFontFailures(
  tab: Tab,
  initial: readonly FontFailure[],
  report: ((detail: { failures: FontFailure[] }) => void) | undefined,
): Promise<void> {
  if (!report) return
  const failures = await tab.evaluate(() => (window as VideoWindow).__segnaviaVideoFontFailures ?? [])
  report({ failures: [...initial, ...failures] })
}

export async function captureVideoFrames(
  tab: Tab,
  timeline: DeckTimeline,
  fps: number,
  outputSize: PixelSize,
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
      const stage = player.shadowRoot?.querySelector('segnavia-stage') as VideoStage | null
      if (slideId && stage?.hasAuthoringFrame(slideId)) {
        await player.authoringFrameReady(slideId)
        player.freezeAuthoringFrame(slideId, frame.slideLocalMs)
      }
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    }, frame)
    const screenshot = await tab.screenshot({ type: 'png' })
    const view = new DataView(screenshot.buffer, screenshot.byteOffset, screenshot.byteLength)
    const actual = { width: view.getUint32(16), height: view.getUint32(20) }
    if (actual.width < outputSize.width || actual.height < outputSize.height) {
      throw new RenderRefusedError(
        `deckVideo frame came back ${actual.width}x${actual.height}, short of the requested ${outputSize.width}x${outputSize.height} output at this device pixel ratio; the browser drew fewer pixels than the frame needs; request a nearby even output size to clear this refusal.`,
      )
    }
    await write(screenshot)
    progress?.(completed + 1)
  }
}

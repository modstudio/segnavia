import type { ContentValue } from './content-value.ts'
import { comparableContent, sameContent } from './content-value.ts'
import type { DeckController, DeckState, ResolvedContent } from './controller.ts'
import { deckFolioAt, deckFolios } from './deck-folios.ts'
import { FrameEntry, type FrameReadiness } from './frame-entry.ts'
import type { PoolOptions } from './frame-pool-options.ts'
import type { FrameTitle } from './frame-title.ts'
import { stageCanvas } from './stage-content.ts'

export interface FrameEvents {
  mounted: (slideId: string, content: ResolvedContent) => void
  released: (slideId: string, content: ResolvedContent) => void
}

interface AddFrameOptions {
  entries: Map<string, FrameEntry>
  events: FrameEvents
  host: HTMLElement
  index: number
  content: ResolvedContent
  state: DeckState
  controller: DeckController
  pool: PoolOptions
  mount: boolean
}

export function addFrame({ entries, events, host, index, content, state, controller, pool, mount }: AddFrameOptions): HTMLElement | null {
  const deck = state.deck
  const slide = deck?.slides[index]
  if (!deck || !slide) return null
  const folio = deckFolioAt(deckFolios(deck), index)
  const existing = entries.get(slide.id)
  const comparable = comparableContent(
    content,
    (path) => controller.url(path),
    deck.scripts,
    `${pool.fontCss ?? ''}${pool.css}`,
    pool.csp,
    pool.origins,
    pool.forms,
  )
  if (existing && canReuseFrame({ readiness: existing.ready, sameResolution: existing.content === content }, existing.value, comparable))
    return existing.canvas
  const entry = new FrameEntry(slide.id, comparable, content)
  // A failure is reported only while this entry is the frame the pool holds for the slide: one raised
  // while the canvas is built waits until the entry is registered, and one from a replaced or cleared
  // frame is not a fact about the frame now held.
  const report = (error: Error) => {
    if (entries.get(slide.id) === entry) pool.reportSlideError(slide.id, error)
  }
  const canvas = stageCanvas(controller, deck, slide, content, {
    css: pool.css,
    csp: pool.csp,
    forms: pool.forms,
    origins: pool.origins,
    fontCss: pool.fontCss,
    frameTitle: pool.frameTitle,
    loaded: () => entry.markLoaded(pool),
    failed: (error) => {
      entry.markFailed(error)
      report(error)
    },
    slots: pool.slots,
    folio,
    device: pool.device ?? 'desktop',
    size: pool.size ?? deck.size,
    preflight: pool.preflight,
    serveFrame: pool.serveFrame,
    bridgeForHost: pool.bridgeForHost,
  })
  entry.canvas = canvas
  entries.set(slide.id, entry)
  if (existing) {
    existing.dispose()
    existing.canvas.replaceWith(canvas)
    events.released(existing.id, existing.content)
  } else if (mount) host.append(canvas)
  if (existing || mount) events.mounted(entry.id, entry.content)
  if (entry.failure) report(entry.failure)
  return canvas
}

interface FrameReuseState {
  readiness: FrameReadiness
  sameResolution: boolean
}

export function canReuseFrame(state: FrameReuseState, current: ContentValue, next: ContentValue): boolean {
  return sameContent(current, next) && (state.readiness !== 'failed' || state.sameResolution)
}

export function removeFrame(
  entries: Map<string, FrameEntry>,
  controller: DeckController | null,
  events: FrameEvents,
  id: string,
  entry: FrameEntry,
) {
  entry.dispose()
  entry.canvas.remove()
  entries.delete(id)
  controller?.forgetContent(id)
  events.released(entry.id, entry.content)
}

export function syncFrames(
  entries: Map<string, FrameEntry>,
  pending: { id: string; visibleId: string } | null,
  state: DeckState,
  frameTitle: FrameTitle,
) {
  const deck = state.deck
  if (!deck || !state.slide) return
  const folios = deckFolios(deck)
  for (const [index, slide] of deck.slides.entries()) {
    const canvas = entries.get(slide.id)?.canvas
    if (!canvas) continue
    const incoming = slide.id === pending?.id
    const visible = pending ? slide.id === pending.visibleId : slide.id === state.slide.id
    canvas.toggleAttribute('data-active', visible)
    canvas.toggleAttribute('data-incoming', incoming)
    canvas.setAttribute('aria-hidden', String(!visible))
    canvas.inert = !visible
    const frame = canvas.querySelector('iframe')
    const folio = deckFolioAt(folios, index)
    if (frame) frame.title = frameTitle(deck.title, folio.number)
  }
}

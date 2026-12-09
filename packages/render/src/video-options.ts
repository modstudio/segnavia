import {
  type AsOfDay,
  DECK_VIDEO_DEFAULTS,
  type Deck,
  type Device,
  deckVideoBasisInputs,
  deterministicNewId,
  documentHasId,
  fingerprintValue,
  type NewId,
} from '@segnavia/format'
import type { SlotPrintOptions } from '@segnavia/html'
import { RenderRefusedError } from './errors.ts'
import { parseRenderCallOptions } from './render-call-options.ts'
import type { DeckVideoOptions } from './renderer.ts'

export interface DeckVideoProgress {
  frames: number
  total: number
}

export type ParsedDeckVideoOptions = Omit<DeckVideoOptions, 'fps' | 'captions' | 'untimedHoldMs' | 'device'> & {
  fps: number
  captions: boolean
  untimedHoldMs: number
  device: Device
}

export type PreparedDeckVideoOptions = ParsedDeckVideoOptions & {
  frameCss: string
  fontCss: string
  fontFailures: import('@segnavia/format').FontFailure[]
  day: AsOfDay
}

export interface DeckVideo {
  path: string
  durationMs: number
  basis: string
  size: { width: number; height: number }
  fps: number
}

function refuse(message: string): never {
  throw new RenderRefusedError(message)
}

export function deckVideoNewId(input: unknown, supplied: NewId | undefined): NewId {
  if (supplied) return supplied
  const identityInput = withoutVideoNarration(input)
  const identity = documentHasId(input) ? input : { id: `deck-video-${fingerprintValue(identityInput)}`, input: identityInput }
  return deterministicNewId(identity)
}

function withoutVideoNarration(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutVideoNarration)
  if (typeof value !== 'object' || value === null) return value
  return Object.fromEntries(
    Object.entries(value)
      .filter(([name]) => name !== 'notes' && name !== 'narration')
      .map(([name, child]) => [name, withoutVideoNarration(child)]),
  )
}

function refuseUnsupportedDeck(deck: Deck): void {
  const live = deck.slides.findIndex((slide) => slide.narration?.kind !== 'text' && slide.narration?.live)
  if (live >= 0) refuse(`deckVideo slide ${live + 1} narrates with live browser speech; voice it to render a video and clear this refusal.`)
}

export function parseDeckVideoOptions(deck: Deck, options: DeckVideoOptions): ParsedDeckVideoOptions {
  return prepareDeckVideoOptions(deck, parseRenderCallOptions('deckVideo', options))
}

export function prepareDeckVideoOptions(deck: Deck, parsed: DeckVideoOptions): ParsedDeckVideoOptions {
  const fills = (parsed.slots as SlotPrintOptions | undefined)?.fills
  if (fills && (parsed.slots?.fill || parsed.slots?.source)) {
    refuse('deckVideo slots.fills cannot be given together with slots.fill or slots.source; pass one fill per deckVideo call to clear this refusal.')
  }
  if (fills && fills.length > 1) {
    refuse(`deckVideo slots.fills has ${fills.length} fills; render one fill per deckVideo call to clear this refusal.`)
  }
  const slots = fills ? { ...parsed.slots, fills: undefined, ...(fills[0] ?? {}) } : parsed.slots
  const fps = parsed.fps ?? DECK_VIDEO_DEFAULTS.fps
  const untimedHoldMs = parsed.untimedHoldMs ?? DECK_VIDEO_DEFAULTS.untimedHoldMs
  refuseUnsupportedDeck(deck)
  if (parsed.signal?.aborted) refuse('deckVideo was aborted; pass a signal that has not been aborted to clear this refusal.')
  const basis = deckVideoBasisInputs(deck, { ...parsed, fps, untimedHoldMs })
  if (basis.captions && !parsed.playerCss) {
    refuse("Captions need playerCss: deckVideo paints captions only with the host's stylesheet. Pass playerCss, or set captions: false.")
  }
  return {
    ...parsed,
    slots,
    fps,
    untimedHoldMs,
    captions: basis.captions,
    device: basis.device,
  }
}

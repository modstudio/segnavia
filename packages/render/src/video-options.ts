import {
  type AsOfDay,
  DECK_VIDEO_DEFAULTS,
  DEVICES,
  type Deck,
  type Device,
  deckVideoBasisInputs,
  deterministicNewId,
  documentHasId,
  fingerprintValue,
  type NewId,
} from '@segnavia/format'
import { type AsOfInputs, parseAsOfInputs, type SlotPrintOptions } from '@segnavia/html'
import { RenderRefusedError } from './errors.ts'
import { parseRenderOptions, type RenderOptions } from './options.ts'
import { parseVideoPlayerStyle } from './video-player-style.ts'

export interface DeckVideoProgress {
  frames: number
  total: number
}

type DeckVideoRenderOptions = Pick<
  RenderOptions,
  | 'newId'
  | 'edition'
  | 'origins'
  | 'assets'
  | 'css'
  | 'fonts'
  | 'fontSource'
  | 'brandSource'
  | 'fontLoad'
  | 'localFonts'
  | 'limits'
  | 'boundMs'
  | 'slots'
  | 'placements'
>

export interface DeckVideoOptions extends DeckVideoRenderOptions, AsOfInputs {
  size: { width: number; height: number }
  fps?: number
  captions?: boolean
  untimedHoldMs?: number
  device?: Device
  playerStyle?: Record<string, string>
  playerCss?: string
  outputPath: string
  onProgress?: (progress: DeckVideoProgress) => void
  signal?: AbortSignal
}

export interface ParsedDeckVideoOptions extends DeckVideoOptions {
  fps: number
  captions: boolean
  untimedHoldMs: number
  device: Device
}

export interface PreparedDeckVideoOptions extends ParsedDeckVideoOptions {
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

function parseVideoSize(size: DeckVideoOptions['size']): DeckVideoOptions['size'] {
  if (!size || !Number.isInteger(size.width) || !Number.isInteger(size.height)) {
    refuse('deckVideo options.size needs integer width and height; pass even integers from 16 through 4096 to clear this refusal.')
  }
  for (const [name, value] of Object.entries(size)) {
    if (value < 16 || value > 4096) refuse(`deckVideo size ${name} is ${value}; pass a value from 16 through 4096 to clear this refusal.`)
    if (value % 2 !== 0) refuse(`deckVideo size ${name} is odd; pass an even ${name} for H.264 yuv420p to clear this refusal.`)
  }
  return size
}

function refuseUnsupportedDeck(deck: Deck): void {
  const live = deck.slides.findIndex((slide) => slide.narration?.kind !== 'text' && slide.narration?.live)
  if (live >= 0) refuse(`deckVideo slide ${live + 1} narrates with live browser speech; voice it to render a video and clear this refusal.`)
}

function parseVideoPlayerCss(value: unknown): string | undefined {
  if (value === undefined) return value
  if (typeof value !== 'string') return refuse('deckVideo playerCss needs to be a string; pass CSS text or omit it to clear this refusal.')
  for (const [pattern, token] of [
    [/url\(/i, 'url()'],
    [/@import/i, '@import'],
  ] as const) {
    if (pattern.test(value)) {
      refuse(
        `deckVideo playerCss contains ${token}; the video chrome takes no external resources. Remove it, and pass fonts through the fonts option, to clear this refusal.`,
      )
    }
  }
  return value
}

function refuseUnstyledCaptions(captions: boolean, playerCss: string | undefined): void {
  if (captions && !playerCss) {
    refuse("Captions need playerCss: deckVideo paints captions only with the host's stylesheet. Pass playerCss, or set captions: false.")
  }
}

export function parseDeckVideoOptions(deck: Deck, options: DeckVideoOptions): ParsedDeckVideoOptions {
  const parsed = parseAsOfInputs(parseRenderOptions(options))
  const fills = (parsed.slots as SlotPrintOptions | undefined)?.fills
  if (fills && (parsed.slots?.fill || parsed.slots?.source)) {
    refuse('deckVideo slots.fills cannot be given together with slots.fill or slots.source; pass one fill per deckVideo call to clear this refusal.')
  }
  if (fills && fills.length > 1) {
    refuse(`deckVideo slots.fills has ${fills.length} fills; render one fill per deckVideo call to clear this refusal.`)
  }
  const slots = fills ? { ...parsed.slots, fills: undefined, ...(fills[0] ?? {}) } : parsed.slots
  const size = parseVideoSize(parsed?.size)
  const playerStyle = parseVideoPlayerStyle(parsed.playerStyle)
  const playerCss = parseVideoPlayerCss(parsed.playerCss)
  const fps = parsed.fps ?? DECK_VIDEO_DEFAULTS.fps
  if (!Number.isInteger(fps) || fps < 1 || fps > 60) refuse(`deckVideo fps is ${fps}; pass an integer from 1 through 60 to clear this refusal.`)
  const untimedHoldMs = parsed.untimedHoldMs ?? DECK_VIDEO_DEFAULTS.untimedHoldMs
  if (!Number.isFinite(untimedHoldMs) || untimedHoldMs < 0)
    refuse('deckVideo untimedHoldMs needs to be a nonnegative finite number; pass one to clear this refusal.')
  if (typeof parsed.outputPath !== 'string' || parsed.outputPath.length === 0) {
    refuse('deckVideo outputPath is missing; pass the MP4 output file path to clear this refusal.')
  }
  if (parsed.device !== undefined && !DEVICES.includes(parsed.device)) {
    refuse('deckVideo device needs to be desktop, tablet or phone; pass one of those devices or omit it to clear this refusal.')
  }
  refuseUnsupportedDeck(deck)
  if (parsed.signal?.aborted) refuse('deckVideo was aborted; pass a signal that has not been aborted to clear this refusal.')
  const basis = deckVideoBasisInputs(deck, { ...parsed, size, fps, untimedHoldMs })
  refuseUnstyledCaptions(basis.captions, playerCss)
  return {
    ...parsed,
    slots,
    playerStyle,
    playerCss,
    size,
    fps,
    untimedHoldMs,
    captions: basis.captions,
    device: basis.device,
  }
}

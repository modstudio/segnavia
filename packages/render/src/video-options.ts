import { DEVICES, type Deck, type Device, deviceForWidth } from '@segnavia/format'
import type { AsOfInputs } from '@segnavia/html'
import { RenderRefusedError } from './errors.ts'
import type { ComposedRenderInput } from './options.ts'
import { refuseUnknownOptions } from './render-option-keys.ts'

export interface DeckVideoProgress {
  frames: number
  total: number
}

export interface DeckVideoOptions extends ComposedRenderInput, AsOfInputs {
  size: { width: number; height: number }
  fps?: number
  captions?: boolean
  untimedHoldMs?: number
  device?: Device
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

export function parseDeckVideoOptions(deck: Deck, options: DeckVideoOptions): ParsedDeckVideoOptions {
  refuseUnknownOptions('deckVideo', options)
  const size = parseVideoSize(options?.size)
  const fps = options.fps ?? 30
  if (!Number.isInteger(fps) || fps < 1 || fps > 60) refuse(`deckVideo fps is ${fps}; pass an integer from 1 through 60 to clear this refusal.`)
  const untimedHoldMs = options.untimedHoldMs ?? 5000
  if (!Number.isFinite(untimedHoldMs) || untimedHoldMs < 0)
    refuse('deckVideo untimedHoldMs needs to be a nonnegative finite number; pass one to clear this refusal.')
  if (typeof options.outputPath !== 'string' || options.outputPath.length === 0) {
    refuse('deckVideo outputPath is missing; pass the MP4 output file path to clear this refusal.')
  }
  if (options.device !== undefined && !DEVICES.includes(options.device)) {
    refuse('deckVideo device needs to be desktop, tablet or phone; pass one of those devices or omit it to clear this refusal.')
  }
  refuseUnsupportedDeck(deck)
  if (options.signal?.aborted) refuse('deckVideo was aborted; pass a signal that has not been aborted to clear this refusal.')
  return {
    ...options,
    size,
    fps,
    untimedHoldMs,
    captions: options.captions ?? deck.captions === 'on',
    device: options.device ?? deviceForWidth(size.width, DEVICES),
  }
}

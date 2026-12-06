import type { AsOfDay } from './as-of.ts'
import type { Deck } from './deck.ts'
import { DEVICES, type Device, deviceForWidth } from './device.ts'
import { fingerprintValue } from './document-fingerprint.ts'

export const DECK_VIDEO_RENDERER_VERSION = '0.62.0'
export const DECK_VIDEO_DEFAULTS = { fps: 30, untimedHoldMs: 5000 } as const

// The color scheme a deck video's player renders in; the live player's `auto` has no meaning for a fixed render.
export type DeckVideoTheme = 'light' | 'dark'

export interface DeckVideoBasisOptions {
  size: { width: number; height: number }
  fps?: number
  captions?: boolean
  untimedHoldMs?: number
  device?: Device
  css?: string
  day?: AsOfDay
  playerStyle?: Record<string, string>
  theme?: DeckVideoTheme
}

function withoutNotes(deck: Deck): Deck {
  return {
    ...deck,
    slides: deck.slides.map(({ notes: _notes, ...slide }) => slide),
  }
}

export interface DeckVideoBasisInputs {
  size: { width: number; height: number }
  fps: number
  captions: boolean
  untimedHoldMs: number
  device: Device
  css?: string
  day?: AsOfDay
  playerStyle?: Record<string, string>
  theme?: DeckVideoTheme
}

export function deckVideoBasisInputs(deck: Deck, options: DeckVideoBasisOptions): DeckVideoBasisInputs {
  return {
    size: options.size,
    fps: options.fps ?? DECK_VIDEO_DEFAULTS.fps,
    captions: options.captions ?? deck.captions === 'on',
    untimedHoldMs: options.untimedHoldMs ?? DECK_VIDEO_DEFAULTS.untimedHoldMs,
    device: options.device ?? deviceForWidth(options.size.width, DEVICES),
    ...(options.css ? { css: options.css } : {}),
    ...(options.day === undefined ? {} : { day: options.day }),
    ...(options.playerStyle && Object.keys(options.playerStyle).length > 0 ? { playerStyle: options.playerStyle } : {}),
    ...(options.theme === undefined ? {} : { theme: options.theme }),
  }
}

export function deckVideoBasis(deck: Deck, options: DeckVideoBasisOptions): string {
  const inputs = deckVideoBasisInputs(deck, options)
  return fingerprintValue({
    renderer: DECK_VIDEO_RENDERER_VERSION,
    deck: withoutNotes(deck),
    ...inputs,
  })
}

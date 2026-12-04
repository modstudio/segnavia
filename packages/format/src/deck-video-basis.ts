import type { Deck } from './deck.ts'
import type { Device } from './device.ts'
import { fingerprintValue } from './document-fingerprint.ts'

export const DECK_VIDEO_RENDERER_VERSION = '0.61.0'

export interface DeckVideoBasisOptions {
  size: { width: number; height: number }
  fps?: number
  captions?: boolean
  untimedHoldMs?: number
  device?: Device
}

function withoutNotes(deck: Deck): Deck {
  return {
    ...deck,
    slides: deck.slides.map(({ notes: _notes, ...slide }) => slide),
  }
}

export function deckVideoBasis(deck: Deck, options: DeckVideoBasisOptions): string {
  return fingerprintValue({
    renderer: DECK_VIDEO_RENDERER_VERSION,
    deck: withoutNotes(deck),
    size: options.size,
    fps: options.fps ?? 30,
    captions: options.captions ?? deck.captions === 'on',
    untimedHoldMs: options.untimedHoldMs ?? 5000,
    device: options.device,
  })
}

import type { AsOfDay } from './as-of.ts'
import { withoutFields } from './closed-object.ts'
import type { Deck } from './deck.ts'
import { DEVICES, type Device, deviceForWidth } from './device.ts'
import { fingerprintValue } from './document-fingerprint.ts'

export const DECK_VIDEO_RENDERER_VERSION = '0.66.0'
export const DECK_VIDEO_DEFAULTS = { fps: 30, untimedHoldMs: 5000 } as const

export interface DeckVideoBasisOptions {
  size: { width: number; height: number }
  fps?: number | undefined
  captions?: boolean | undefined
  untimedHoldMs?: number | undefined
  device?: Device | undefined
  css?: string | undefined
  playerCss?: string | undefined
  day?: AsOfDay | undefined
  playerStyle?: Readonly<Record<string, string | undefined>> | undefined
}

function withoutNotes(deck: Deck): Deck {
  return {
    ...deck,
    slides: deck.slides.map((slide) => withoutFields(slide, ['notes'])),
  }
}

export interface DeckVideoBasisInputs {
  size: { width: number; height: number }
  fps: number
  captions: boolean
  untimedHoldMs: number
  device: Device
  css?: string
  playerCss?: string
  day?: AsOfDay
  playerStyle?: Record<string, string>
}

export function deckVideoBasisInputs(deck: Deck, options: DeckVideoBasisOptions): DeckVideoBasisInputs {
  const playerStyle = options.playerStyle
    ? Object.fromEntries(
        Object.entries(options.playerStyle).flatMap(([key, value]) => (value === undefined ? [] : [[key, value] as const])),
      )
    : undefined
  return {
    size: options.size,
    fps: options.fps ?? DECK_VIDEO_DEFAULTS.fps,
    captions: options.captions ?? deck.captions === 'on',
    untimedHoldMs: options.untimedHoldMs ?? DECK_VIDEO_DEFAULTS.untimedHoldMs,
    device: options.device ?? deviceForWidth(options.size.width, DEVICES),
    ...(options.css ? { css: options.css } : {}),
    ...(options.playerCss ? { playerCss: options.playerCss } : {}),
    ...(options.day === undefined ? {} : { day: options.day }),
    ...(playerStyle && Object.keys(playerStyle).length > 0 ? { playerStyle } : {}),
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

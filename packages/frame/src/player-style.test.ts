import { expect, test } from 'bun:test'
import { PLAYER_STYLE_PROPERTIES } from '@segnavia/format'
import { CORNER_SCALE_CSS, TOKENS_CSS } from './controls-style.ts'
import { COMPACT_PLAYER_WIDTH } from './player-layout.ts'
import { PLAYER_CSS } from './player-style.ts'

test('every player custom property read is in the public player style list', async () => {
  const captionSource = await Bun.file(new URL('./caption.ts', import.meta.url)).text()
  const styles = `${PLAYER_CSS}${TOKENS_CSS}${CORNER_SCALE_CSS}${captionSource}`
  const reads = [...styles.matchAll(/var\((--segnavia-[a-z-]+)/g)].map((match) => match[1]).sort()
  expect([...new Set(reads)]).toEqual([...PLAYER_STYLE_PROPERTIES].sort())
})

test('the player gives its stage and rail slide canvases a white backdrop by default', () => {
  expect(PLAYER_CSS).toContain('segnavia-stage,segnavia-rail{--_segnavia-shot-backdrop:var(--segnavia-shot-backdrop,#fff)}')
})

test('compact widths put host actions on one row at the bottom, below the rail', () => {
  expect(PLAYER_CSS).toContain(`@container (max-width:${COMPACT_PLAYER_WIDTH}px)`)
  expect(PLAYER_CSS).toContain('"start center end" "device device device" "sound sound sound" "rail rail rail" "actions actions actions" "below below below"')
  expect(PLAYER_CSS).toContain('.actions slot[name="actions"]::slotted(*){flex:1 1 0;inline-size:auto;')
  expect(PLAYER_CSS).toContain(':host(:not([data-actions])) .actions{display:none}')
  expect(PLAYER_CSS).toContain('padding-inline-start:12px')
  expect(PLAYER_CSS).toContain('padding-inline-end:12px')
  expect(PLAYER_CSS).not.toContain('padding:0 0 12px 12px')
  expect(PLAYER_CSS).toContain('padding-block-end:var(--segnavia-bar-height,96px)')
})

test('the desk rail takes its size from the body row and compact restores content height', () => {
  expect(PLAYER_CSS).toContain(':host([rail]) segnavia-rail{display:block;contain:size;block-size:0;min-block-size:100%;overflow:hidden}')
  expect(PLAYER_CSS).toContain(
    ':host([rail]) segnavia-rail{border-inline-end:0;border-block-start:1px solid var(--_line);contain:none;block-size:auto;min-block-size:0;overflow:visible}',
  )
})

test('only overlay captions use a dark caption box while the overlay bar keeps its scrim', () => {
  const rules = [...PLAYER_CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
    selector: match[1]?.trim(),
    declarations: match[2],
  }))
  const overlayCaption = ':host([controls="overlay"]:not([data-presenting])) segnavia-caption'
  const overlayBar = ':host([controls="overlay"]:not([data-presenting])) .bar'
  const overlayCaptionDeclarations = rules
    .filter(({ selector }) => selector === overlayCaption)
    .map(({ declarations }) => declarations)
    .join(';')
  const overlayBarDeclarations = rules
    .filter(({ selector }) => selector === overlayBar)
    .map(({ declarations }) => declarations)
    .join(';')
  const below = rules.find(({ selector }) => selector === 'segnavia-caption')

  expect(overlayCaptionDeclarations).toContain('color-scheme:dark')
  expect(overlayCaptionDeclarations).toContain('--_caption-background:var(--segnavia-caption-background,rgb(0 0 0 / .8))')
  expect(overlayCaptionDeclarations).toContain('--_caption-current-background:var(--_accent)')
  expect(overlayCaptionDeclarations).toContain('--_caption-current-ink:var(--_accent-ink)')
  expect(overlayCaptionDeclarations).not.toContain('linear-gradient')
  expect(overlayBarDeclarations).toContain('color-scheme:dark')
  expect(overlayBarDeclarations).toContain('linear-gradient(to top,var(--segnavia-overlay-scrim,rgb(0 0 0 / .72)),transparent)')
  expect(below?.declarations).not.toContain('color-scheme')
  expect(below?.declarations).not.toContain('--_caption-background')
})

interface Rgb {
  red: number
  green: number
  blue: number
  alpha: number
}

function parseColor(value: string): Rgb {
  const shorthand = value.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i)
  if (shorthand) {
    return {
      red: Number.parseInt(`${shorthand[1]}${shorthand[1]}`, 16),
      green: Number.parseInt(`${shorthand[2]}${shorthand[2]}`, 16),
      blue: Number.parseInt(`${shorthand[3]}${shorthand[3]}`, 16),
      alpha: 1,
    }
  }
  const hex = value.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i)
  if (hex) {
    return { red: Number.parseInt(hex[1] ?? '', 16), green: Number.parseInt(hex[2] ?? '', 16), blue: Number.parseInt(hex[3] ?? '', 16), alpha: 1 }
  }
  const rgb = value.match(/^rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)\)$/)
  if (!rgb) throw new Error(`Unsupported test color: ${value}`)
  return { red: Number(rgb[1]), green: Number(rgb[2]), blue: Number(rgb[3]), alpha: Number(rgb[4]) }
}

function compositeOverWhite({ red, green, blue, alpha }: Rgb): Rgb {
  return {
    red: red * alpha + 255 * (1 - alpha),
    green: green * alpha + 255 * (1 - alpha),
    blue: blue * alpha + 255 * (1 - alpha),
    alpha: 1,
  }
}

function luminance(color: Rgb): number {
  const channel = (value: number) => {
    const normalized = value / 255
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(color.red) + 0.7152 * channel(color.green) + 0.0722 * channel(color.blue)
}

function contrast(left: Rgb, right: Rgb): number {
  const [lighter, darker] = [luminance(left), luminance(right)].sort((a, b) => b - a)
  return ((lighter ?? 0) + 0.05) / ((darker ?? 0) + 0.05)
}

function darkTokenDefault(property: string): Rgb {
  const value = TOKENS_CSS.match(new RegExp(`var\\(${property},light-dark\\([^,]+,([^\\)]+)\\)\\)`))?.[1]
  if (!value) throw new Error(`Missing dark default for ${property}`)
  return parseColor(value)
}

test('the default overlay caption box and current-word chip meet their contrast floors', () => {
  const backgroundValue = PLAYER_CSS.match(/var\(--segnavia-caption-background,(rgb\([^)]+\))\)/)?.[1]
  if (!backgroundValue) throw new Error('Missing default caption background')
  const unspokenValue = PLAYER_CSS.match(/segnavia-caption\{z-index:[^}]*color:(#[0-9a-f]+)/i)?.[1]
  if (!unspokenValue) throw new Error('Missing overlay caption host color')
  const background = compositeOverWhite(parseColor(backgroundValue))
  const spoken = contrast(darkTokenDefault('--segnavia-ink'), background)
  const unspoken = contrast(parseColor(unspokenValue), background)
  const chip = darkTokenDefault('--segnavia-accent')
  const accentInk = contrast(darkTokenDefault('--segnavia-accent-ink'), chip)
  const chipAgainstBackground = contrast(chip, background)

  expect(spoken).toBeGreaterThanOrEqual(4.5)
  expect(unspoken).toBeGreaterThanOrEqual(4.5)
  expect(accentInk).toBeGreaterThanOrEqual(4.5)
  expect(chipAgainstBackground).toBeGreaterThanOrEqual(3)
})

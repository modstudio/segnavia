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

test('only overlay captions force the dark color scheme used by their scrim', () => {
  const rules = [...PLAYER_CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
    selector: match[1]?.trim(),
    declarations: match[2],
  }))
  const overlayCaption = ':host([controls="overlay"]:not([data-presenting])) segnavia-caption'
  const overlayBar = ':host([controls="overlay"]:not([data-presenting])) .bar'
  const overlay = rules.find(({ selector }) => {
    const parts = selector?.split(',').map((part) => part.trim())
    return parts?.length === 2 && parts.includes(overlayCaption) && parts.includes(overlayBar)
  })
  const below = rules.find(({ selector }) => selector === 'segnavia-caption')

  expect(overlay?.selector?.split(',').map((part) => part.trim())).toContain(overlayBar)
  expect(overlay?.declarations).toContain('color-scheme:dark')
  expect(below?.declarations).not.toContain('color-scheme')
})

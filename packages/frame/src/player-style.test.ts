import { expect, test } from 'bun:test'
import { PLAYER_STYLE_PROPERTIES } from '@segnavia/format'
import { COMPACT_PLAYER_WIDTH } from './player-layout.ts'
import { PLAYER_CSS } from './player-style.ts'

test('the player reads only public geometry properties', async () => {
  const sources = await Promise.all(
    ['./caption.ts', './controls-style.ts', './rail.ts'].map((relative) => Bun.file(new URL(relative, import.meta.url)).text()),
  )
  const reads = [...`${PLAYER_CSS}${sources.join('')}`.matchAll(/var\((--segnavia-[a-z-]+)/g)].map((match) => match[1]).sort()
  expect([...new Set(reads)]).toEqual([...PLAYER_STYLE_PROPERTIES].sort())
})

test('compact geometry remains in the player stylesheet', () => {
  expect(PLAYER_CSS).toContain(`@container (max-width:${COMPACT_PLAYER_WIDTH}px)`)
  expect(PLAYER_CSS).toContain('padding-block-end:var(--segnavia-bar-height,96px)')
  expect(PLAYER_CSS).toContain(':host([rail]) segnavia-rail{display:block;contain:size;block-size:0;min-block-size:100%;overflow:hidden}')
})

import { expect, test } from 'bun:test'
import type { Deck } from '@segnavia/format'
import { renderDeckVideo } from './deck-video.ts'
import { parseRenderCallOptions } from './render-call-options.ts'
import { deckVideoNewId, prepareDeckVideoOptions } from './video-options.ts'

test('default video ids are stable when the document and its blocks have no ids', () => {
  const input = { type: 'document', kind: 'deck', children: [{ type: 'slide', content: { kind: 'html', html: '<p>One</p>' } }] }
  const first = deckVideoNewId(input, undefined)
  const second = deckVideoNewId(structuredClone(input), undefined)
  expect([first(), first('slide'), first('slide')]).toEqual([second(), second('slide'), second('slide')])
})

test('default video ids ignore narration and speaker notes', () => {
  const slide = { type: 'slide', content: { kind: 'html', html: '<p>One</p>' }, notes: 'private', narration: { text: 'First' } }
  const changed = { ...slide, notes: 'changed', narration: { text: 'Second' } }
  const first = deckVideoNewId({ type: 'document', kind: 'deck', children: [slide] }, undefined)
  const second = deckVideoNewId({ type: 'document', kind: 'deck', children: [changed] }, undefined)
  expect([first(), first('slide'), first('slide')]).toEqual([second(), second('slide'), second('slide')])
})

test('a missing ffmpegPath refuses before spawning or writing', async () => {
  const deck = {
    title: 'Video',
    size: { width: 640, height: 360 },
    layout: 'responsive',
    fit: 'contain',
    frame: false,
    scripts: 'refuse',
    slides: [{ id: 'one', content: { kind: 'html', html: '<p>One</p>' }, holdMs: 500 }],
  } as Deck
  const options = prepareDeckVideoOptions(
    deck,
    parseRenderCallOptions('deckVideo', {
      size: deck.size,
      outputPath: '/this/path/must/not/exist/video.mp4',
    }),
  )
  const prepared = {
    ...options,
    frameCss: '',
    fontCss: '',
    fontFailures: [],
    day: { date: '2026-12-06', zone: 'UTC', kind: 'current' as const },
  }
  let tabs = 0
  const withTab = async () => {
    tabs++
    throw new Error('A missing encoder path must refuse before opening the render tab.')
  }

  await expect(
    renderDeckVideo(deck, prepared, undefined, withTab as never, {
      signal: new AbortController().signal,
      remaining: () => 1000,
    }),
  ).rejects.toThrow('deckVideo needs ffmpegPath; pass a working ffmpeg binary to openRenderer to clear this refusal.')
  expect(tabs).toBe(0)
})

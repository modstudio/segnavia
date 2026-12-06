import { expect, test } from 'bun:test'
import type { Deck } from '@segnavia/format'
import { renderDeckVideo } from './deck-video.ts'
import { parseDeckVideoOptions } from './video-options.ts'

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
  const options = parseDeckVideoOptions(deck, {
    size: deck.size,
    outputPath: '/this/path/must/not/exist/video.mp4',
  })
  let tabs = 0
  const withTab = async () => {
    tabs++
    throw new Error('A missing encoder path must refuse before opening the render tab.')
  }

  await expect(
    renderDeckVideo(deck, options, undefined, withTab as never, {
      signal: new AbortController().signal,
      remaining: () => 1000,
    }),
  ).rejects.toThrow('deckVideo needs ffmpegPath; pass a working ffmpeg binary to openRenderer to clear this refusal.')
  expect(tabs).toBe(0)
})

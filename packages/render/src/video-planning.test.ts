import { describe, expect, test } from 'bun:test'
import { type Deck, deckVideoBasis } from '@segnavia/format'
import { deckTimeline, positionAt } from '@segnavia/frame/timeline'
import { assertVideoDuration } from './deck-video.ts'
import { parseRenderCallOptions } from './render-call-options.ts'
import type { DeckVideoOptions } from './renderer.ts'
import { audioFilterGraph, narrationPlacements } from './video-audio.ts'
import { videoEncoderArguments } from './video-encoder-args.ts'
import { videoDeck, videoFrameAt, videoFrameCount, videoTimeline } from './video-frames.ts'
import { prepareDeckVideoOptions } from './video-options.ts'

const deck = {
  title: 'Video',
  size: { width: 1280, height: 720 },
  layout: 'responsive',
  fit: 'contain',
  frame: false,
  scripts: 'refuse',
  captions: 'on',
  slides: [
    {
      id: 'voiced',
      content: { kind: 'html', html: '<h1>One</h1>' },
      beforeMs: 250,
      afterMs: 250,
      narration: {
        text: 'hello',
        words: [{ text: 'hello', startMs: 0, endMs: 1000 }],
        durationMs: 1000,
        audio: 'https://assets.test/one.wav',
        live: false,
        cues: [],
      },
    },
    { id: 'untimed', content: { kind: 'html', html: '<h1>Two</h1>' } },
  ],
} as Deck

const parseDeckVideoOptions = (source: Deck, options: DeckVideoOptions) =>
  prepareDeckVideoOptions(source, parseRenderCallOptions('deckVideo', options))

describe('video options', () => {
  test('resolves defaults including captions and device', () => {
    const raw = { size: { width: 1080, height: 1920 }, outputPath: 'video.mp4', playerCss: 'segnavia-player::part(caption){color:white}' }
    const parsed = parseDeckVideoOptions(deck, raw)
    expect(parsed).toMatchObject({
      fps: 30,
      captions: true,
      untimedHoldMs: 5000,
      device: 'desktop',
    })
    expect(deckVideoBasis(deck, raw)).toBe(deckVideoBasis(deck, parsed))
  })

  test('keeps a valid player style', () => {
    const playerStyle = { '--segnavia-caption-size': '18px' }
    expect(
      parseDeckVideoOptions(deck, {
        size: { width: 1920, height: 1080 },
        outputPath: 'video.mp4',
        playerStyle,
        playerCss: 'segnavia-player::part(caption){color:white}',
      }),
    ).toMatchObject({
      playerStyle,
    })
  })

  test('requires host css when captions are enabled', () => {
    const options = { size: { width: 1920, height: 1080 }, outputPath: 'video.mp4' }
    const message =
      "Captions need playerCss: deckVideo paints captions only with the host's stylesheet. Pass playerCss, or set captions: false."
    expect(() => parseDeckVideoOptions(deck, options)).toThrow(message)
    expect(() => parseDeckVideoOptions(deck, { ...options, playerCss: '' })).toThrow(message)
    expect(parseDeckVideoOptions(deck, { ...options, playerCss: 'segnavia-player::part(caption){color:white}' })).toMatchObject({
      captions: true,
    })
    expect(parseDeckVideoOptions(deck, { ...options, captions: false })).toMatchObject({ captions: false })
  })

  test('refuses invalid public inputs with remedies', () => {
    const first = deck.slides[0]
    if (!first?.narration || first.narration.kind === 'text') throw new Error('Expected voiced narration.')
    expect(() => parseDeckVideoOptions(deck, { size: { width: 17, height: 1080 }, outputPath: 'x' })).toThrow('pass an even width')
    expect(() => parseDeckVideoOptions(deck, { size: { width: 1920, height: 1080 }, fps: 61, outputPath: 'x' })).toThrow('1 through 60')
    expect(() => parseDeckVideoOptions(deck, { size: { width: 1920, height: 1080 }, outputPath: '' })).toThrow(
      'pass the MP4 output file path',
    )
    expect(() => parseDeckVideoOptions(deck, { size: { width: 17, height: 1080 }, fps: 61, outputPath: 'x' })).toThrow('pass an even width')
    expect(() =>
      parseDeckVideoOptions(deck, { size: { width: 1920, height: 1080 }, fps: 61, outputPath: 'x', playerCss: '@import "theme.css"' }),
    ).toThrow('playerCss contains @import')
    const controller = new AbortController()
    controller.abort()
    expect(() => parseDeckVideoOptions(deck, { size: { width: 1920, height: 1080 }, outputPath: 'x', signal: controller.signal })).toThrow(
      'signal',
    )
    const live = { ...deck, slides: [{ ...first, narration: { ...first.narration, live: true } }] } as Deck
    expect(() => parseDeckVideoOptions(live, { size: { width: 1920, height: 1080 }, outputPath: 'x' })).toThrow('slide 1')
    expect(() =>
      parseDeckVideoOptions(deck, {
        size: { width: 1920, height: 1080 },
        outputPath: 'x',
        playerStyle: null as unknown as Record<string, string>,
      }),
    ).toThrow('needs to be a plain object')
    class PlayerStyleInput {
      '--segnavia-caption-size' = '18px'
    }
    expect(() =>
      parseDeckVideoOptions(deck, { size: { width: 1920, height: 1080 }, outputPath: 'x', playerStyle: new PlayerStyleInput() }),
    ).toThrow('needs to be a plain object')
    expect(() =>
      parseDeckVideoOptions(deck, {
        size: { width: 1920, height: 1080 },
        outputPath: 'x',
        playerCss: null as unknown as string,
      }),
    ).toThrow('playerCss needs to be a string')
    expect(() =>
      parseDeckVideoOptions(deck, {
        size: { width: 1920, height: 1080 },
        outputPath: 'x',
        playerCss: 'segnavia-player{background:URL(host.png)}',
      }),
    ).toThrow(
      'deckVideo playerCss contains url(); the video chrome takes no external resources. Remove it, and pass fonts through the fonts option, to clear this refusal.',
    )
    expect(() =>
      parseDeckVideoOptions(deck, {
        size: { width: 1920, height: 1080 },
        outputPath: 'x',
        playerCss: '@IMPORT "host.css"',
      }),
    ).toThrow(
      'deckVideo playerCss contains @import; the video chrome takes no external resources. Remove it, and pass fonts through the fonts option, to clear this refusal.',
    )
    expect(() =>
      parseDeckVideoOptions(deck, {
        size: { width: 1920, height: 1080 },
        outputPath: 'x',
        slots: { fills: [{ fill: { id: 'one', values: {} } }, { fill: { id: 'two', values: {} } }] },
      }),
    ).toThrow('slots.fills has 2 fills; render one fill per deckVideo call')
    const fill = { id: 'one', values: { name: 'Ada' } }
    expect(
      parseDeckVideoOptions(deck, {
        size: { width: 1920, height: 1080 },
        outputPath: 'x',
        playerCss: 'x{}',
        slots: { fills: [{ fill }] },
      }).slots,
    ).toEqual({ fill, fills: undefined })
  })
})

describe('video frame plan', () => {
  test('uses untimed holds and floors frame time from its index', () => {
    const timeline = videoTimeline(deck, 5000)
    expect(timeline.totalMs).toBe(6500)
    expect(videoFrameCount(timeline.totalMs, 30)).toBe(195)
    expect(videoFrameAt(timeline, 30, 1)).toEqual({ index: 1, timeMs: 33, slideIndex: 0, slideLocalMs: 33 })
    expect(videoFrameAt(timeline, 30, 45)).toMatchObject({ timeMs: 1500, slideIndex: 1, slideLocalMs: 0 })
  })

  test('the player deck and frame plan agree across consecutive untimed slides', () => {
    const untimed = {
      ...deck,
      slides: deck.slides.slice(1).flatMap((slide) => [
        { ...slide, id: 'one' },
        { ...slide, id: 'two' },
      ]),
    } as Deck
    const timeline = videoTimeline(untimed, 5000)
    const playerTimeline = deckTimeline(videoDeck(untimed, 5000))
    for (let index = 0; index < videoFrameCount(timeline.totalMs, 30); index++) {
      const frame = videoFrameAt(timeline, 30, index)
      expect(positionAt(playerTimeline, frame.timeMs).index).toBe(frame.slideIndex)
    }
    expect(videoFrameAt(timeline, 30, 150).slideIndex).toBe(1)
  })

  test('a zero-duration plan refuses before encoding', () => {
    const untimed = { ...deck, slides: deck.slides.slice(1) } as Deck
    expect(() => assertVideoDuration(videoTimeline(untimed, 0).totalMs)).toThrow(
      'deckVideo has no duration; give a slide a hold, narration or a positive untimedHoldMs to clear this refusal.',
    )
  })
})

describe('video audio plan', () => {
  test('places narration after its before pause and delays in milliseconds', () => {
    const timeline = videoTimeline(deck, 5000)
    expect(narrationPlacements(deck, timeline)).toEqual([{ slideIndex: 0, url: 'https://assets.test/one.wav', startMs: 250 }])
    expect(audioFilterGraph([{ startMs: 250 }], timeline.totalMs)).toContain('adelay=250:all=1')
    expect(audioFilterGraph([], timeline.totalMs)).toContain('anullsrc=')
  })
})

describe('video encoder arguments', () => {
  test('requests portable H.264, AAC and faststart output', () => {
    const args = videoEncoderArguments({
      fps: 30,
      durationMs: 6500,
      audioPaths: ['one.wav'],
      filterGraph: 'graph',
      outputPath: 'video.mp4',
      size: { width: 1080, height: 1920 },
    })
    expect(args).toContain('image2pipe')
    expect(args).toContain('libx264')
    expect(args).toContain('yuv420p')
    expect(args).toContain('aac')
    expect(args).toContain('+faststart')
    expect(args).toContain('pipe,file')
    expect(args).toContain('[0:v:0]crop=1080:1920:0:0[video];graph')
    expect(args).toContain('[video]')
    expect(args.at(-1)).toBe('video.mp4')
  })
})

import { describe, expect, test } from 'bun:test'
import type { Deck } from '@segnavia/format'
import { audioFilterGraph, narrationPlacements } from './video-audio.ts'
import { videoEncoderArguments } from './video-encoder-args.ts'
import { videoFrameAt, videoFrameCount, videoTimeline } from './video-frames.ts'
import { parseDeckVideoOptions } from './video-options.ts'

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

describe('video options', () => {
  test('resolves defaults including captions and device', () => {
    expect(parseDeckVideoOptions(deck, { size: { width: 1080, height: 1920 }, outputPath: 'video.mp4' })).toMatchObject({
      fps: 30,
      captions: true,
      untimedHoldMs: 5000,
      device: 'desktop',
    })
  })

  test('refuses invalid public inputs with remedies', () => {
    const first = deck.slides[0]
    if (!first?.narration || first.narration.kind === 'text') throw new Error('Expected voiced narration.')
    expect(() => parseDeckVideoOptions(deck, { size: { width: 17, height: 1080 }, outputPath: 'x' })).toThrow('pass an even width')
    expect(() => parseDeckVideoOptions(deck, { size: { width: 1920, height: 1080 }, fps: 61, outputPath: 'x' })).toThrow('1 through 60')
    expect(() => parseDeckVideoOptions(deck, { size: { width: 1920, height: 1080 }, outputPath: '' })).toThrow('pass the MP4 output file path')
    const controller = new AbortController()
    controller.abort()
    expect(() => parseDeckVideoOptions(deck, { size: { width: 1920, height: 1080 }, outputPath: 'x', signal: controller.signal })).toThrow('signal')
    const live = { ...deck, slides: [{ ...first, narration: { ...first.narration, live: true } }] } as Deck
    expect(() => parseDeckVideoOptions(live, { size: { width: 1920, height: 1080 }, outputPath: 'x' })).toThrow('slide 1')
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
    const args = videoEncoderArguments({ fps: 30, durationMs: 6500, audioPaths: ['one.wav'], filterGraph: 'graph', outputPath: 'video.mp4' })
    expect(args).toContain('image2pipe')
    expect(args).toContain('libx264')
    expect(args).toContain('yuv420p')
    expect(args).toContain('aac')
    expect(args).toContain('+faststart')
    expect(args).toContain('pipe,file')
    expect(args.at(-1)).toBe('video.mp4')
  })
})

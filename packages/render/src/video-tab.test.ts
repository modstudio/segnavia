import { expect, test } from 'bun:test'
import type { Deck } from '@segnavia/format'
import type { DeckTimeline } from '@segnavia/frame/timeline'
import { captureVideoFrames, prepareVideoTab } from './video-tab.ts'

test('the player receives materialized timing for every untimed slide', async () => {
  const deck = {
    title: 'Untimed',
    size: { width: 640, height: 360 },
    layout: 'responsive',
    fit: 'contain',
    frame: false,
    scripts: 'refuse',
    slides: [
      { id: 'one', content: { kind: 'html', html: '<p>One</p>' } },
      { id: 'two', content: { kind: 'html', html: '<p>Two</p>' } },
    ],
  } as Deck
  let evaluatedDeck: Deck | undefined
  const tab = {
    addScriptTag: async () => {},
    evaluate: async (_body: unknown, value: { deck: Deck }) => {
      evaluatedDeck = value.deck
    },
  }
  await prepareVideoTab(tab as never, '', deck, deck.size, 5000)
  expect(evaluatedDeck?.slides.map((slide) => slide.holdMs)).toEqual([5000, 5000])
})

test('frame capture waits for the active author frame before freezing it', async () => {
  const events: string[] = []
  let releaseReady = () => {}
  const ready = new Promise<void>((resolve) => {
    releaseReady = resolve
  })
  const player = {
    controller: {
      state: { slide: { id: 'one' } },
      async seek() {
        events.push('seek')
      },
    },
    authoringFrameReady() {
      events.push('ready')
      return ready
    },
    freezeAuthoringFrame() {
      events.push('freeze')
    },
  }
  const documentDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const frameDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'requestAnimationFrame')
  Object.assign(globalThis, {
    document: { getElementById: () => player },
    requestAnimationFrame: (callback: FrameRequestCallback) => {
      events.push('paint')
      queueMicrotask(() => callback(0))
      return 1
    },
  })
  try {
    const tab = {
      evaluate: async (body: (frame: unknown) => Promise<void>, frame: unknown) => body(frame),
      screenshot: async () => {
        events.push('screenshot')
        return new Uint8Array([1])
      },
    }
    const timeline: DeckTimeline = { slides: [{ startMs: 0, durationMs: 1000, untimed: false }], totalMs: 1000 }
    const capture = captureVideoFrames(tab as never, timeline, 1, async () => {}, undefined)
    await Promise.resolve()
    await Promise.resolve()
    expect(events).toEqual(['seek', 'ready'])
    releaseReady()
    await capture
    expect(events).toEqual(['seek', 'ready', 'freeze', 'paint', 'paint', 'screenshot'])
  } finally {
    if (documentDescriptor) Object.defineProperty(globalThis, 'document', documentDescriptor)
    else Reflect.deleteProperty(globalThis, 'document')
    if (frameDescriptor) Object.defineProperty(globalThis, 'requestAnimationFrame', frameDescriptor)
    else Reflect.deleteProperty(globalThis, 'requestAnimationFrame')
  }
})

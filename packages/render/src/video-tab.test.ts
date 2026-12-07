import { expect, test } from 'bun:test'
import type { Deck } from '@segnavia/format'
import type { DeckTimeline } from '@segnavia/frame/timeline'
import { captureVideoFrames, prepareVideoTab, reportVideoFontFailures } from './video-tab.ts'

function png(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(24)
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0)
  bytes.set([0x49, 0x48, 0x44, 0x52], 12)
  const view = new DataView(bytes.buffer)
  view.setUint32(16, width)
  view.setUint32(20, height)
  return bytes
}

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
  let evaluatedOptions: { frameCss?: string; playerCss?: string; fontCss?: string; playerStyle?: Record<string, string> } | undefined
  let evaluatedPlayerStyle: Record<string, string> | undefined
  const tab = {
    addScriptTag: async () => {},
    evaluate: async (
      _body: unknown,
      value?: { deck?: Deck; frameCss?: string; playerCss?: string; fontCss?: string; playerStyle?: Record<string, string> },
    ) => {
      if (!value?.deck) {
        if (value) evaluatedPlayerStyle = value as Record<string, string>
        return
      }
      evaluatedDeck = value.deck
      evaluatedOptions = value
    },
  }
  await prepareVideoTab(
    tab as never,
    '',
    deck,
    deck.size,
    5000,
    'body{color:red}',
    '@font-face{}',
    { '--segnavia-caption-size': '18px' },
    'segnavia-player::part(caption){color:white}',
  )
  expect(evaluatedDeck?.slides.map((slide) => slide.holdMs)).toEqual([5000, 5000])
  expect(evaluatedOptions).toMatchObject({
    frameCss: 'body{color:red}',
    playerCss: 'segnavia-player::part(caption){color:white}',
    fontCss: '@font-face{}',
  })
  expect(evaluatedPlayerStyle).toEqual({ '--segnavia-caption-size': '18px' })
})

test('host player css styles exported parts from the tab document', async () => {
  const events: string[] = []
  const root = {
    append(style: { textContent: string }) {
      events.push(`root:${style.textContent}`)
    },
    querySelector(selector: string) {
      if (selector === 'segnavia-stage') return { bridgeForHost: false, renderSize: undefined }
      if (selector === '.screen') return { style: { setProperty() {} } }
      return null
    },
  }
  const player = {
    shadowRoot: root,
    style: { setProperty() {} },
    controller: { async loadDeckValue() {} },
    css: '',
  }
  const documentDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const customElementsDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'customElements')
  const frameDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'requestAnimationFrame')
  Object.assign(globalThis, {
    document: {
      fonts: { ready: Promise.resolve() },
      getElementById: () => player,
      createElement: () => ({ textContent: '' }),
      head: { append: (style: { textContent: string }) => events.push(`head:${style.textContent}`) },
    },
    window: { addEventListener() {}, dispatchEvent() {} },
    customElements: { whenDefined: async () => {} },
    requestAnimationFrame: (callback: FrameRequestCallback) => {
      callback(0)
      return 1
    },
  })
  try {
    const tab = {
      evaluate: async (body: (value?: never) => unknown, value?: never) => body(value),
      addScriptTag: async () => {},
    }
    const playerCss = 'segnavia-player::part(caption){color:white}'
    const frameCss = 'body{color:red}'
    await prepareVideoTab(tab as never, '', { slides: [] } as unknown as Deck, { width: 1, height: 1 }, 0, frameCss, '', {}, playerCss)
    expect(events[0]?.startsWith('root::host{')).toBe(true)
    expect(events[1]).toBe(`head:${playerCss}`)
    expect(player.css).toBe(frameCss)
  } finally {
    for (const [name, descriptor] of [
      ['document', documentDescriptor],
      ['window', windowDescriptor],
      ['customElements', customElementsDescriptor],
      ['requestAnimationFrame', frameDescriptor],
    ] as const) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor)
      else Reflect.deleteProperty(globalThis, name)
    }
  }
})

test('font failures are merged and reported after the video tab has loaded them', async () => {
  const events: string[] = []
  const resolved = { font: 'resolved', family: 'Resolved', style: 'normal' as const, weight: 400, reason: 'unsupplied' as const }
  const frame = { font: 'frame', family: 'Frame', style: 'normal' as const, weight: 400, reason: 'unloaded' as const }
  const tab = {
    evaluate: async () => {
      events.push('loaded')
      return [frame]
    },
  }
  await reportVideoFontFailures(tab as never, [resolved], ({ failures }) => {
    events.push('reported')
    expect(failures).toEqual([resolved, frame])
  })
  expect(events).toEqual(['loaded', 'reported'])
})

test('a failing embedded face is collected before the player loads and reported afterward', async () => {
  const events: string[] = []
  const frame = { font: 'frame', family: 'Frame', weight: 400, reason: 'unloaded' as const }
  let fontFailure: ((event: unknown) => void) | undefined
  const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.assign(globalThis, {
    window: {
      addEventListener(type: string, listener: (event: unknown) => void) {
        if (type === 'fontfailure') fontFailure = listener
      },
    },
  })
  try {
    const tab = {
      evaluate: async (body: () => unknown, value?: unknown) => (value ? undefined : body()),
      addScriptTag: async () => {
        events.push('player-loaded')
        fontFailure?.({ detail: { failures: [frame] } })
      },
    }
    await prepareVideoTab(tab as never, '', { slides: [] } as unknown as Deck, { width: 1, height: 1 }, 0)
    await reportVideoFontFailures(tab as never, [], ({ failures }) => {
      events.push('reported')
      expect(failures).toEqual([frame])
    })
    expect(events).toEqual(['player-loaded', 'reported'])
  } finally {
    if (windowDescriptor) Object.defineProperty(globalThis, 'window', windowDescriptor)
    else Reflect.deleteProperty(globalThis, 'window')
  }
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
    shadowRoot: { querySelector: () => ({ hasAuthoringFrame: () => true }) },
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
        return png(1, 1)
      },
    }
    const timeline: DeckTimeline = { slides: [{ startMs: 0, durationMs: 1000, untimed: false }], totalMs: 1000 }
    const capture = captureVideoFrames(tab as never, timeline, 1, { width: 1, height: 1 }, async () => {}, undefined)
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

test('frame capture does not wait or freeze a frameless slide', async () => {
  const events: string[] = []
  const player = {
    controller: {
      state: { slide: { id: 'image' } },
      async seek() {
        events.push('seek')
      },
    },
    shadowRoot: {
      querySelector: () => ({
        hasAuthoringFrame() {
          events.push('has-frame')
          return false
        },
      }),
    },
    authoringFrameReady() {
      throw new Error('A frameless slide must not wait for authoring readiness.')
    },
    freezeAuthoringFrame() {
      throw new Error('A frameless slide must not be frozen as an authoring frame.')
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
        return png(1, 1)
      },
    }
    const timeline: DeckTimeline = { slides: [{ startMs: 0, durationMs: 1000, untimed: false }], totalMs: 1000 }
    await captureVideoFrames(tab as never, timeline, 1, { width: 1, height: 1 }, async () => {})
    expect(events).toEqual(['seek', 'has-frame', 'paint', 'paint', 'screenshot'])
  } finally {
    if (documentDescriptor) Object.defineProperty(globalThis, 'document', documentDescriptor)
    else Reflect.deleteProperty(globalThis, 'document')
    if (frameDescriptor) Object.defineProperty(globalThis, 'requestAnimationFrame', frameDescriptor)
    else Reflect.deleteProperty(globalThis, 'requestAnimationFrame')
  }
})

test('frame capture does not wait or freeze an unbridged URL slide', async () => {
  const events: string[] = []
  const player = {
    controller: {
      state: { slide: { id: 'direct' } },
      async seek() {
        events.push('seek')
      },
    },
    shadowRoot: { querySelector: () => ({ hasAuthoringFrame: () => false }) },
    authoringFrameReady() {
      throw new Error('An unbridged URL slide cannot report authoring readiness.')
    },
    freezeAuthoringFrame() {
      throw new Error('An unbridged URL slide must not be frozen.')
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
      screenshot: async () => png(1, 1),
    }
    const timeline: DeckTimeline = { slides: [{ startMs: 0, durationMs: 1000, untimed: false }], totalMs: 1000 }
    await captureVideoFrames(tab as never, timeline, 1, { width: 1, height: 1 }, async () => {})
    expect(events).toEqual(['seek', 'paint', 'paint'])
  } finally {
    if (documentDescriptor) Object.defineProperty(globalThis, 'document', documentDescriptor)
    else Reflect.deleteProperty(globalThis, 'document')
    if (frameDescriptor) Object.defineProperty(globalThis, 'requestAnimationFrame', frameDescriptor)
    else Reflect.deleteProperty(globalThis, 'requestAnimationFrame')
  }
})

test.each([
  ['width', { width: 1079, height: 1920 }],
  ['height', { width: 1080, height: 1919 }],
] as const)('refuses a screenshot whose %s is short of the output', async (_dimension, actual) => {
  const timeline: DeckTimeline = { slides: [{ startMs: 0, durationMs: 1000, untimed: false }], totalMs: 1000 }
  const tab = {
    evaluate: async () => {},
    screenshot: async () => png(actual.width, actual.height),
  }
  await expect(captureVideoFrames(tab as never, timeline, 1, { width: 1080, height: 1920 }, async () => {})).rejects.toThrow(
    `deckVideo frame came back ${actual.width}x${actual.height}, short of the requested 1080x1920 output at this device pixel ratio; the browser drew fewer pixels than the frame needs; request a nearby even output size to clear this refusal.`,
  )
})

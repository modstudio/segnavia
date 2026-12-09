import { afterAll, expect, test } from 'bun:test'
import { Deck, deviceStageSize } from '@segnavia/format'
import { MESSAGE } from './bridge.ts'
import type { DeckState } from './controller.ts'
import { initialDeckState } from './controller-types.ts'
import { DeckRefusedError, SlideRefusedError } from './deck-refusal.ts'
import { BridgeReadyTimeoutError, FrameEntry } from './frame-entry.ts'
import { SlideFrameError } from './slide-frame-error.ts'

type MessageListener = (event: MessageEvent) => void

const messageListeners = new Set<MessageListener>()

const replacedGlobals = new Map(
  ['HTMLElement', 'ResizeObserver', 'matchMedia', 'window'].map(
    (name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const,
  ),
)

class TestElement extends EventTarget {
  dataset: Record<string, string> = {}
  style = { setProperty() {}, removeProperty() {} }
  isConnected = false
  private attributes = new Map<string, string>()

  hasAttribute(name: string) {
    return this.attributes.has(name)
  }

  getAttribute(name: string) {
    return this.attributes.get(name) ?? null
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, value)
  }

  removeAttribute(name: string) {
    this.attributes.delete(name)
  }

  toggleAttribute(name: string, force: boolean) {
    if (force) this.setAttribute(name, '')
    else this.removeAttribute(name)
  }

  querySelector() {
    return null
  }

  querySelectorAll() {
    return []
  }
}

Object.assign(globalThis, {
  HTMLElement: TestElement,
  ResizeObserver: class {
    observe() {}
    disconnect() {}
  },
  matchMedia: () => ({ matches: false }),
  window: {
    addEventListener(name: string, listener: MessageListener) {
      if (name === 'message') messageListeners.add(listener)
    },
    removeEventListener(name: string, listener: MessageListener) {
      if (name === 'message') messageListeners.delete(listener)
    },
    visualViewport: { addEventListener() {}, removeEventListener() {} },
  },
})

afterAll(() => {
  for (const [name, descriptor] of replacedGlobals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor)
    else Reflect.deleteProperty(globalThis, name)
  }
})

const { SegnaviaStage } = await import('./stage.ts')
const { DeckController } = await import('./controller.ts')
type Stage = InstanceType<typeof SegnaviaStage>

function selectionState(scripts: 'refuse' | 'sandboxed', id = 'one'): DeckState {
  const content = { kind: 'html' as const, html: `<p>${id}</p>` }
  const deck = Deck.parse({
    title: 'Selection',
    size: { width: 400, height: 200 },
    scripts,
    slides: [{ id, content }],
  })
  const slide = deck.slides[0]
  if (!slide) throw new Error('Expected a slide.')
  return { ...initialDeckState(), deck, slide, content }
}

function harness(scripts: 'refuse' | 'sandboxed' = 'refuse') {
  const posts: Array<{ type: string; id: number }> = []
  const contentWindow = { postMessage: (message: { type: string; id: number }) => posts.push(message) }
  const frame = { contentWindow } as unknown as HTMLIFrameElement
  let ready: (() => void) | undefined
  let shownFrame: HTMLIFrameElement | null = frame
  const stage = new SegnaviaStage() as Stage & Record<string, unknown>
  const state = selectionState(scripts)
  Object.assign(stage, {
    dataset: {},
    attached: { state, addEventListener() {}, removeEventListener() {} },
    pool: {
      activeFrame: () => frame,
      contentFor: () => state.content,
      shownFrame: () => shownFrame,
      waitForActiveFrame(_frame: HTMLIFrameElement, post: () => void) {
        ready = post
        return () => {
          ready = undefined
        }
      },
      clear() {},
      cancelPending() {},
      releaseWaits() {},
    },
    frameRebuilder: { rebuild() {} },
    update() {},
  })
  const dispatch = (source: unknown, data: unknown) => {
    for (const listener of [...messageListeners]) listener({ source, data } as MessageEvent)
  }
  return { contentWindow, dispatch, frame, posts, setPending: () => (shownFrame = null), stage, state, takeReady: () => ready }
}

test('stage selection follows the shown slide, readiness, and lifecycle cancellation', async () => {
  const sandboxed = harness('sandboxed')
  await expect(sandboxed.stage.readSelection()).rejects.toThrow('while author scripts run')
  expect(sandboxed.posts).toEqual([])

  const refused = harness()
  const selected = refused.stage.readSelection()
  expect(refused.posts).toEqual([])
  refused.takeReady()?.()
  expect(refused.posts).toHaveLength(1)
  refused.dispatch(refused.contentWindow, {
    type: MESSAGE.selection,
    id: refused.posts[0]?.id,
    text: 'Selection',
    pageText: 'Shown slide',
  })
  expect(await selected).toEqual({ text: 'Selection', pageText: 'Shown slide' })

  const turning = harness()
  turning.setPending()
  await expect(turning.stage.readSelection()).rejects.toThrow('no frame is mounted')
  expect(turning.posts).toEqual([])

  const changed = harness()
  const changedRead = changed.stage.readSelection()
  ;(changed.stage as unknown as { onChange(event: CustomEvent): void }).onChange(
    new CustomEvent('change', { detail: selectionState('refuse', 'two') }),
  )
  await expect(changedRead).rejects.toThrow('slide changed before it replied')

  const replaced = harness()
  const replacedRead = replaced.stage.readSelection()
  replaced.stage.controller = {
    state: initialDeckState(),
    connectWindow() {},
    disconnectWindow() {},
    addEventListener() {},
    removeEventListener() {},
  } as never
  await expect(replacedRead).rejects.toThrow('slide changed before it replied')

  const disconnected = harness()
  const disconnectedRead = disconnected.stage.readSelection()
  Object.assign(disconnected.stage, { attached: null })
  disconnected.stage.disconnectedCallback()
  await expect(disconnectedRead).rejects.toThrow('slide changed before it replied')
})

test('stage device property and attribute rebuild at device size without changing playback state', async () => {
  let elapsed = 0
  const controller = new DeckController({
    hash: null,
    persist: false,
    clock: () => ({
      word: () => null,
      ended: () => false,
      elapsed: () => elapsed,
      progress: () => elapsed / 100,
      pause() {},
      resume() {},
      seek(value) {
        elapsed = value
      },
      muted: false,
      stop() {},
    }),
    schedule: () => () => {},
  })
  await controller.loadDeckValue({
    title: 'Device stage',
    size: { width: 1000, height: 500 },
    slides: [
      {
        id: 'shown',
        content: { kind: 'html', html: '<p>Shown</p>' },
        narration: {
          text: 'Shown',
          words: [{ text: 'Shown', startMs: 0, endMs: 100 }],
          durationMs: 100,
          audio: null,
          live: false,
          cues: [],
        },
      },
    ],
  })
  await controller.play()
  await controller.seek(50)
  const before = controller.state
  const properties = new Map<string, string>()
  const poolOptions: Array<{ device: string; size: { width: number; height: number } }> = []
  let rebuilds = 0
  const stage = new SegnaviaStage() as Stage & Record<string, unknown>
  const attributes = new Map<string, string>()
  Object.assign(stage, {
    getAttribute: (name: string) => attributes.get(name) ?? null,
    setAttribute: (name: string, value: string) => attributes.set(name, value),
    removeAttribute: (name: string) => attributes.delete(name),
    hasAttribute: (name: string) => attributes.has(name),
    querySelector: () => null,
    querySelectorAll: () => [],
    dataset: {},
    style: {
      setProperty(name: string, value: string) {
        properties.set(name, value)
      },
      removeProperty() {},
    },
    pool: {
      failureFor: () => null,
      update(_state: DeckState, _controller: unknown, options: { device: string; size: { width: number; height: number } }) {
        poolOptions.push(options)
      },
    },
    frameRebuilder: { rebuild: () => rebuilds++ },
  })
  stage.controller = controller
  stage.device = 'phone'
  expect(stage.getAttribute('device')).toBe('phone')
  const changed = new Promise<void>((resolve) => controller.addEventListener('change', () => resolve(), { once: true }))
  stage.attributeChangedCallback('device', null, 'phone')
  await changed

  expect(stage.device).toBe('phone')
  expect(controller.device).toBe('phone')
  expect(rebuilds).toBeGreaterThan(1)
  expect(properties.get('--segnavia-aspect')).toBe('390 / 844')
  expect(poolOptions.at(-1)).toMatchObject({
    device: 'phone',
    size: deviceStageSize(before.deck as NonNullable<DeckState['deck']>, 'phone'),
  })
  expect(controller.state).toMatchObject({
    index: before.index,
    elapsedMs: before.elapsedMs,
    slideElapsedMs: before.slideElapsedMs,
    playing: before.playing,
  })

  stage.setAttribute('device', 'unknown')
  const reset = new Promise<void>((resolve) => controller.addEventListener('change', () => resolve(), { once: true }))
  stage.attributeChangedCallback('device', 'phone', 'unknown')
  await reset
  expect(String(stage.device)).toBe('desktop')
  expect(controller.device).toBe('desktop')
  controller.destroy()
})

class TestController extends EventTarget {
  public state: DeckState

  constructor(state: DeckState) {
    super()
    this.state = state
  }
  connectWindow() {}
  disconnectWindow() {}
}

test('stage refusal wiring follows controller, content, and frame recovery', () => {
  const stage = new SegnaviaStage() as Stage & Record<string, unknown>
  Object.assign(stage, { dataset: {}, style: undefined, frameRebuilder: { rebuild() {} } })
  let changes = 0
  stage.addEventListener('refusalchange', () => changes++)
  const first = new TestController(selectionState('refuse'))
  stage.controller = first as never

  const deckRefusal = new DeckRefusedError(new Error('invalid'))
  first.dispatchEvent(new ErrorEvent('error', { error: deckRefusal, message: deckRefusal.message }))
  expect(stage.refusal).toBe(deckRefusal)
  expect(stage.dataset.refused).toBe('deck')

  stage.controller = null
  expect(stage.refusal).toBeNull()
  expect(stage.dataset.refused).toBeUndefined()

  const second = new TestController(selectionState('refuse'))
  stage.controller = second as never
  expect(stage.refusal).toBeNull()

  const slideRefusal = new SlideRefusedError(0, 'one', new Error('content failed'))
  second.dispatchEvent(new ErrorEvent('error', { error: slideRefusal, message: slideRefusal.message }))
  expect(stage.refusal).toBe(slideRefusal)
  const refreshed = { ...second.state, content: { kind: 'html' as const, html: '<p>fresh</p>' } }
  Object.assign(stage, { slotDeck: refreshed.deck, resolvedSlots: undefined })
  ;(stage as unknown as { update(state: DeckState): void }).update(refreshed)
  expect(stage.refusal).toBeNull()

  expect(changes).toBe(4)
})

test("a frame's ready window message clears its bridge timeout refusal and releases authoring capture", async () => {
  const content = { kind: 'url' as const, src: 'one.html', bridge: true as const }
  const deck = Deck.parse({ title: 'Ready', scripts: 'refuse', slides: [{ id: 'one', content: { kind: 'url', src: 'one.html' } }] })
  const state = { ...initialDeckState(), deck, slide: deck.slides[0] ?? null, content }
  const entry = new FrameEntry('one', { content, scripts: 'refuse', css: '', cspExtra: '', forms: undefined, origins: '' }, content)
  const failure = new SlideFrameError('one', 0, new BridgeReadyTimeoutError('one', 2))
  entry.markFailed(failure)
  const contentWindow = { postMessage() {} } as unknown as Window
  const frame = { contentWindow } as unknown as HTMLIFrameElement
  const stage = new SegnaviaStage() as Stage & Record<string, unknown>
  Object.assign(stage, {
    dataset: {},
    style: undefined,
    attached: { state, key() {} },
    slotDeck: deck,
    resolvedSlots: undefined,
    pool: {
      activeFrame: () => frame,
      contentFor: () => content,
      cancelPending() {},
      clear() {},
      failureFor: (shown: DeckState) => (shown.content === entry.content ? entry.failure : null),
      frameForSlide: () => frame,
      frames: () => [frame],
      markReady: () => entry.markReady(),
      releaseWaits() {},
      slideIdFor: (source: MessageEventSource | null) => (source === contentWindow ? 'one' : undefined),
    },
  })
  ;(stage as unknown as { update(state: DeckState): void }).update(state)
  expect(stage.refusal).toBe(failure)
  let authoringReady = false
  const ready = stage.authoringFrameReady('one').then(() => {
    authoringReady = true
  })
  await Promise.resolve()
  expect(authoringReady).toBe(false)

  const onMessage = (stage as unknown as { onMessage(event: MessageEvent): void }).onMessage
  messageListeners.add(onMessage)
  for (const listener of [...messageListeners]) listener({ source: contentWindow, data: { type: MESSAGE.ready } } as MessageEvent)

  expect(stage.refusal).toBeNull()
  await ready
  expect(authoringReady).toBe(true)
  messageListeners.delete(onMessage)
})

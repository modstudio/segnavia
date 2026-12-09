import { expect, test } from 'bun:test'
import type { OriginApproval } from '@segnavia/format'
import type { FormsOption } from './bridge.ts'
import type { DeckState } from './controller-types.ts'

class TestElement extends EventTarget {}
Object.assign(globalThis, {
  HTMLElement: TestElement,
  CustomEvent: class<T> extends Event {
    detail: T
    constructor(type: string, options: CustomEventInit<T> = {}) {
      super(type, options)
      this.detail = options.detail as T
    }
  },
  ErrorEvent: class extends Event {
    error: unknown
    message: string
    constructor(type: string, options: ErrorEventInit = {}) {
      super(type)
      this.error = options.error
      this.message = options.message ?? ''
    }
  },
  ResizeObserver: class {
    observe() {}
    disconnect() {}
  },
  matchMedia: () => ({ matches: false }),
  window: { addEventListener() {}, removeEventListener() {} },
})

const { DeckController } = await import('./controller.ts')
const { EMPTY_SLOTS } = await import('./slot-render.ts')
const { StageFrameRebuilder } = await import('./stage-rebuild.ts')
const { SegnaviaStage } = await import('./stage.ts')

function stageHarness(controller: InstanceType<typeof DeckController>, mountedFrame = true) {
  const rendered: string[] = []
  const formPolicies: Array<'refuse' | undefined> = []
  const fontSheets: string[] = []
  const errors: unknown[] = []
  const failures: unknown[] = []
  let mounted = mountedFrame
  let clears = 0
  const stage = {
    isConnected: true,
    attached: controller,
    slotPreparation: undefined,
    slotDeck: controller.state.deck,
    slotGeneration: 0,
    resolvedSlots: EMPTY_SLOTS,
    slotOptions: undefined,
    fontOptions: undefined,
    fontDeck: null,
    fontInput: undefined,
    fontOrigins: undefined,
    fontGeneration: 0,
    fontResolution: undefined,
    resolvedFonts: undefined,
    authoringRefusesScripts: false,
    css: '',
    cspExtra: '',
    frameTitle: () => '',
    bridgeReadyTimeoutMs: 10_000,
    pool: {
      hasMountedFrame: () => mounted,
      clear() {
        clears++
        mounted = false
      },
      update(state: DeckState, _controller: unknown, options: { forms?: FormsOption; fontCss?: string }) {
        if (state.content?.kind === 'url') rendered.push(state.content.src)
        formPolicies.push(options.forms)
        fontSheets.push(options.fontCss ?? '')
        mounted = true
      },
    },
    style: { setProperty() {} },
    dataset: {},
    querySelector: () => null,
    dispatchEvent(event: Event) {
      if (event.type === 'error') errors.push((event as ErrorEvent).error)
      if (event.type === 'fontfailure') failures.push((event as CustomEvent).detail)
      return true
    },
    cancelSelectionRequests() {},
    cancelSlotPreparation: (SegnaviaStage.prototype as unknown as { cancelSlotPreparation(): void }).cancelSlotPreparation,
    rebuildFrames: (SegnaviaStage.prototype as unknown as { rebuildFrames(): void }).rebuildFrames,
    update: (SegnaviaStage.prototype as unknown as { update(state: DeckState): void }).update,
  }
  Object.assign(stage, {
    frameRebuilder: new StageFrameRebuilder(
      stage.pool,
      () => stage.attached,
      () => stage.isConnected,
      (state) => stage.update(state),
    ),
  })
  Object.defineProperty(stage, 'controller', Object.getOwnPropertyDescriptor(SegnaviaStage.prototype, 'controller') as PropertyDescriptor)
  Object.defineProperty(stage, 'forms', Object.getOwnPropertyDescriptor(SegnaviaStage.prototype, 'forms') as PropertyDescriptor)
  Object.defineProperty(stage, 'origins', Object.getOwnPropertyDescriptor(SegnaviaStage.prototype, 'origins') as PropertyDescriptor)
  return {
    clears: () => clears,
    errors,
    failures,
    fontSheets,
    formPolicies,
    rendered,
    stage: stage as typeof stage & { forms: FormsOption | undefined; origins: Iterable<OriginApproval> },
  }
}

test('resolved stage fonts render through the normal update path without clearing mounted frames', async () => {
  const controller = new DeckController({ hash: null, fonts: { source: { font: async () => undefined } } })
  await controller.loadDeckValue({
    title: 'Deck',
    style: { fonts: { body: { faces: [{}] } } },
    slides: [{ id: 'shown', content: { kind: 'html', html: '<p>Shown</p>' } }],
  })
  const { clears, fontSheets, stage } = stageHarness(controller)

  stage.update(controller.state)
  await Bun.sleep(0)
  await Bun.sleep(0)

  expect(clears()).toBe(0)
  expect(fontSheets).toHaveLength(1)
})

test('resolved stage fonts render the controller attached when they settle', async () => {
  const resolution = Promise.withResolvers<{
    family: string
    faces: [{ family: string; url: string; format: 'woff2' }]
  }>()
  const fonts = { source: { font: () => resolution.promise } }
  const first = new DeckController({ hash: null, fonts })
  const second = new DeckController({ hash: null, fonts })
  const deck = (src: string) => ({
    title: 'Deck',
    style: { fonts: { body: { faces: [{}] } } },
    slides: [{ id: 'shown', content: { kind: 'url' as const, src } }],
  })
  await first.loadDeckValue(deck('first.html'))
  await second.loadDeckValue(deck('second.html'))
  const { fontSheets, rendered, stage } = stageHarness(first)

  stage.update(first.state)
  stage.attached = second
  stage.update(second.state)
  expect(rendered).toEqual([])

  resolution.resolve({
    family: 'Body',
    faces: [{ family: 'Body', url: 'https://fonts.gstatic.com/s/body.woff2', format: 'woff2' }],
  })
  await Bun.sleep(0)
  await Bun.sleep(0)

  expect(rendered).toEqual(['second.html'])
  expect(fontSheets.at(-1)).toContain('https://fonts.gstatic.com/s/body.woff2')
})

test('a stage resolves a URL face once per deck load and puts no font bytes in its frame CSS', async () => {
  let resolutions = 0
  const controller = new DeckController({
    hash: null,
    fonts: {
      source: {
        async font() {
          resolutions++
          return { family: 'Body', faces: [{ family: 'Body', url: 'https://fonts.gstatic.com/s/body.woff2', format: 'woff2' }] }
        },
      },
    },
  })
  await controller.loadDeckValue({
    title: 'Deck',
    style: { fonts: { body: { faces: [{}] } } },
    slides: [{ id: 'shown', content: { kind: 'html', html: '<p>Shown</p>' } }],
  })
  const { fontSheets, stage } = stageHarness(controller)
  stage.update(controller.state)
  await Bun.sleep(0)
  await Bun.sleep(0)
  stage.update(controller.state)
  expect(resolutions).toBe(1)
  expect(fontSheets.at(-1)).toContain('https://fonts.gstatic.com/s/body.woff2')
  expect(fontSheets.at(-1)).not.toContain('data:font/')
})

test('setting approving origins after fonts re-resolves the loaded stage face', async () => {
  const controller = new DeckController({
    hash: null,
    fonts: {
      source: {
        async font() {
          return { family: 'Body', faces: [{ family: 'Body', url: 'https://assets.example/fonts/body.woff2', format: 'woff2' }] }
        },
      },
    },
  })
  await controller.loadDeckValue({
    title: 'Deck',
    style: { fonts: { body: { faces: [{}] } } },
    slides: [{ id: 'shown', content: { kind: 'html', html: '<p>Shown</p>' } }],
  })
  const { fontSheets, stage } = stageHarness(controller)
  stage.update(controller.state)
  await Bun.sleep(0)
  stage.origins = [{ origin: 'https://assets.example', kinds: ['font'], pathname: '/fonts' }]
  await Bun.sleep(0)
  await Bun.sleep(0)
  expect(fontSheets.at(-1)).toContain('https://assets.example/fonts/body.woff2')
})

test('a rejected stage font source reports an error and still renders the deck', async () => {
  const refusal = new Error('font source unavailable')
  const controller = new DeckController({ hash: null, fonts: { source: { font: async () => Promise.reject(refusal) } } })
  await controller.loadDeckValue({
    title: 'Deck',
    style: { fonts: { body: { faces: [{}] } } },
    slides: [{ id: 'shown', content: { kind: 'html', html: '<p>Shown</p>' } }],
  })
  const { errors, fontSheets, stage } = stageHarness(controller)
  stage.update(controller.state)
  await Bun.sleep(0)
  await Bun.sleep(0)
  expect(errors).toEqual([refusal])
  expect(fontSheets).toEqual([''])
})

test('an unsupplied stage face dispatches its bounded failure once', async () => {
  const controller = new DeckController({ hash: null, fonts: { source: { font: async () => undefined } } })
  await controller.loadDeckValue({
    title: 'Deck',
    style: { fonts: { body: { faces: [{}] } } },
    slides: [{ id: 'shown', content: { kind: 'html', html: '<p>Shown</p>' } }],
  })
  const { failures, stage } = stageHarness(controller)
  stage.update(controller.state)
  await Bun.sleep(0)
  await Bun.sleep(0)
  stage.update(controller.state)
  expect(failures).toEqual([{ failures: [{ font: 'body', family: 'body', weight: 400, reason: 'unsupplied' }] }])
})

test('a stage passes its controller form refusal to the frame pool', async () => {
  const controller = new DeckController({ hash: null, forms: 'refuse' })
  await controller.loadDeckValue({
    title: 'Deck',
    scripts: 'sandboxed',
    slides: [{ id: 'shown', content: { kind: 'html', html: '<form></form>' } }],
  })
  const { formPolicies, stage } = stageHarness(controller)
  stage.update(controller.state)
  expect(formPolicies).toEqual(['refuse'])
})

test('setting stage form refusal rebuilds a mounted frame', async () => {
  const controller = new DeckController({ hash: null })
  await controller.loadDeckValue({
    title: 'Deck',
    scripts: 'sandboxed',
    slides: [{ id: 'shown', content: { kind: 'html', html: '<form></form>' } }],
  })
  const { formPolicies, stage } = stageHarness(controller)
  stage.update(controller.state)

  stage.forms = 'refuse'
  await Bun.sleep(0)

  expect(formPolicies).toEqual([undefined, 'refuse'])
})

test('setting slots rebuilds a mounted shown frame with freshly resolved content', async () => {
  let resolutions = 0
  const controller = new DeckController({
    hash: null,
    resolveSlide: () => ({ kind: 'url', src: `minted-${++resolutions}.html` }),
  })
  await controller.loadDeckValue({ title: 'Deck', slides: [{ id: 'shown', content: { kind: 'url', src: 'authored.html' } }] })
  const { rendered, stage } = stageHarness(controller)
  stage.update(controller.state)

  Object.getOwnPropertyDescriptor(SegnaviaStage.prototype, 'slots')?.set?.call(stage, undefined)
  await Bun.sleep(0)

  expect(resolutions).toBe(2)
  expect(rendered).toEqual(['minted-1.html', 'minted-2.html'])
})

test('a failed refresh rebuilds the shown frame from its last resolved content', async () => {
  let resolutions = 0
  const controller = new DeckController({
    hash: null,
    resolveSlide: () => {
      if (++resolutions === 1) return { kind: 'url', src: 'last-resolved.html' }
      throw new Error('spent resolver failed')
    },
  })
  await controller.loadDeckValue({ title: 'Deck', slides: [{ id: 'shown', content: { kind: 'url', src: 'authored.html' } }] })
  const { rendered, stage } = stageHarness(controller)
  stage.update(controller.state)

  Object.getOwnPropertyDescriptor(SegnaviaStage.prototype, 'slots')?.set?.call(stage, undefined)
  await Bun.sleep(0)

  expect(rendered).toEqual(['last-resolved.html', 'last-resolved.html'])
})

test('rebuilding while the shown slide is an incoming mounted frame refreshes it', async () => {
  let resolutions = 0
  const controller = new DeckController({
    hash: null,
    resolveSlide: () => ({ kind: 'url', src: `pending-${++resolutions}.html` }),
  })
  await controller.loadDeckValue({ title: 'Deck', slides: [{ id: 'incoming', content: { kind: 'url', src: 'authored.html' } }] })
  const { rendered, stage } = stageHarness(controller, true)

  stage.rebuildFrames()
  await Bun.sleep(0)

  expect(resolutions).toBe(2)
  expect(rendered).toEqual(['pending-2.html'])
})

test('two stages rebuilding one controller both use the latest refresh', async () => {
  const earlier = Promise.withResolvers<{ kind: 'url'; src: string }>()
  const later = Promise.withResolvers<{ kind: 'url'; src: string }>()
  let resolutions = 0
  const controller = new DeckController({
    hash: null,
    resolveSlide: () => {
      resolutions++
      if (resolutions === 2) return earlier.promise
      if (resolutions === 3) return later.promise
      return { kind: 'url', src: 'shown.html' }
    },
  })
  await controller.loadDeckValue({ title: 'Deck', slides: [{ id: 'shown', content: { kind: 'url', src: 'authored.html' } }] })
  const first = stageHarness(controller)
  const second = stageHarness(controller)
  first.stage.update(controller.state)
  second.stage.update(controller.state)

  Object.getOwnPropertyDescriptor(SegnaviaStage.prototype, 'slots')?.set?.call(first.stage, undefined)
  Object.getOwnPropertyDescriptor(SegnaviaStage.prototype, 'slots')?.set?.call(second.stage, undefined)
  later.resolve({ kind: 'url', src: 'latest.html' })
  await Bun.sleep(0)
  earlier.resolve({ kind: 'url', src: 'stale.html' })
  await Bun.sleep(0)

  expect(first.rendered).toEqual(['shown.html', 'latest.html'])
  expect(second.rendered).toEqual(['shown.html', 'latest.html'])
})

import { expect, test } from 'bun:test'
import type { OriginApproval, PreflightProfileInput } from '@segnavia/format'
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

function stageHarness(controller: InstanceType<typeof DeckController>) {
  let frame: object | undefined
  let mounted = false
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
        frame = undefined
      },
      update() {
        mounted = true
        frame ??= {}
      },
    },
    style: { setProperty() {} },
    dataset: {},
    querySelector: () => null,
    dispatchEvent: () => true,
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
  Object.defineProperties(stage, {
    controller: Object.getOwnPropertyDescriptor(SegnaviaStage.prototype, 'controller') as PropertyDescriptor,
    origins: Object.getOwnPropertyDescriptor(SegnaviaStage.prototype, 'origins') as PropertyDescriptor,
    profile: Object.getOwnPropertyDescriptor(SegnaviaStage.prototype, 'profile') as PropertyDescriptor,
  })
  return {
    clears: () => clears,
    frame: () => frame,
    stage: stage as typeof stage & { origins: Iterable<OriginApproval>; profile: PreflightProfileInput },
  }
}

test('equal stage origins keep the mounted frame and font resolution while different approvals rebuild', async () => {
  let resolutions = 0
  const controller = new DeckController({
    hash: null,
    fonts: {
      source: {
        async font() {
          resolutions++
          return undefined
        },
      },
    },
  })
  await controller.loadDeckValue({
    title: 'Deck',
    style: { fonts: { body: { faces: [{}] } } },
    slides: [{ id: 'shown', content: { kind: 'html', html: '<p>Shown</p>' } }],
  })
  const { clears, frame, stage } = stageHarness(controller)
  stage.origins = [{ origin: 'https://assets.example', kinds: ['font'] }]
  stage.update(controller.state)
  await Bun.sleep(0)
  await Bun.sleep(0)
  const shown = frame()

  stage.origins = [{ kinds: ['font'], origin: 'https://assets.example' }]
  await Bun.sleep(0)
  expect(frame()).toBe(shown)
  expect(resolutions).toBe(1)
  expect(clears()).toBe(1)

  stage.origins = [{ origin: 'https://other.example', kinds: ['font'] }]
  await Bun.sleep(0)
  await Bun.sleep(0)
  expect(frame()).not.toBe(shown)
  expect(resolutions).toBe(2)
  expect(clears()).toBe(2)
})

test('equal stage profiles keep the mounted frame while a different profile rebuilds', async () => {
  const controller = new DeckController({ hash: null })
  await controller.loadDeckValue({ title: 'Deck', slides: [{ id: 'shown', content: { kind: 'html', html: '<p>Shown</p>' } }] })
  const { clears, frame, stage } = stageHarness(controller)
  stage.update(controller.state)
  stage.profile = { 'font-missing': 'warning' }
  await Bun.sleep(0)
  const shown = frame()

  stage.profile = { 'font-missing': 'warning' }
  await Bun.sleep(0)
  expect(frame()).toBe(shown)
  expect(clears()).toBe(1)

  stage.profile = { 'font-missing': 'error' }
  await Bun.sleep(0)
  expect(frame()).not.toBe(shown)
  expect(clears()).toBe(2)
})

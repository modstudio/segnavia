import { expect, test } from 'bun:test'
import { boundPreflightReport, type OriginApproval, PREFLIGHT_PRESETS, type PreflightProfileInput } from '@segnavia/format'
import type { DeckState } from './controller-types.ts'
import { unconstructed } from './link-follow.test-helper.ts'
import { surfacePreflightFor } from './surface-preflight.ts'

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
  let updates = 0
  const stage = Object.assign(new TestElement(), {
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
        updates++
        mounted = true
        frame ??= {}
      },
    },
    style: { setProperty() {} },
    dataset: {},
    querySelector: () => null,
    cancelSelectionRequests() {},
    cancelSlotPreparation: (SegnaviaStage.prototype as unknown as { cancelSlotPreparation(): void }).cancelSlotPreparation,
    rebuildFrames: (SegnaviaStage.prototype as unknown as { rebuildFrames(): void }).rebuildFrames,
    update: (SegnaviaStage.prototype as unknown as { update(state: DeckState): void }).update,
  })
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
    updates: () => updates,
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
  const { clears, frame, stage, updates } = stageHarness(controller)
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
  const rendered = updates()
  stage.update(controller.state)
  expect(updates()).toBe(rendered + 1)
  expect(resolutions).toBe(1)

  stage.origins = [{ origin: 'https://other.example', kinds: ['font'] }]
  await Bun.sleep(0)
  await Bun.sleep(0)
  expect(frame()).not.toBe(shown)
  expect(resolutions).toBe(2)
  expect(clears()).toBe(2)
})

test('mutating stored origins and reassigning them rebuilds the frame', async () => {
  const controller = new DeckController({ hash: null })
  await controller.loadDeckValue({ title: 'Deck', slides: [{ id: 'shown', content: { kind: 'html', html: '<p>Shown</p>' } }] })
  const { clears, stage } = stageHarness(controller)
  stage.update(controller.state)

  const origins = stage.origins as OriginApproval[]
  origins.push({ origin: 'https://assets.example', kinds: ['image'] })
  stage.origins = origins
  await Bun.sleep(0)

  expect(clears()).toBe(1)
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

test('an equal stage profile keeps collected preflight reports', async () => {
  const controller = new DeckController({ hash: null })
  await controller.loadDeckValue({
    title: 'Deck',
    slides: [
      { id: 'first', content: { kind: 'html', html: '<p>First</p>' } },
      { id: 'second', content: { kind: 'html', html: '<p>Second</p>' } },
    ],
  })
  const { stage } = stageHarness(controller)
  const profile = { 'font-missing': 'warning' } as const
  stage.profile = profile
  const preflight = surfacePreflightFor(stage)
  preflight.setSurface(
    [
      { key: 'first', folio: '1' },
      { key: 'second', folio: '2' },
    ],
    'slide',
    true,
  )
  const reports: import('@segnavia/format').PreflightReport[] = []
  stage.addEventListener('preflight', (event) => reports.push((event as CustomEvent<import('@segnavia/format').PreflightReport>).detail))
  const report = boundPreflightReport({ entries: [], facts: { pageCount: 1, pages: [], fits: [] } }, PREFLIGHT_PRESETS.default)
  preflight.receive('first', report)

  stage.profile = { 'font-missing': 'warning' }
  preflight.receive('second', report)

  expect(reports.at(-1)?.coverage).toMatchObject({ measured: 2, total: 2 })
})

test('mutating a stored profile and reassigning it rebuilds the frame', async () => {
  const controller = new DeckController({ hash: null })
  await controller.loadDeckValue({ title: 'Deck', slides: [{ id: 'shown', content: { kind: 'html', html: '<p>Shown</p>' } }] })
  const { clears, stage } = stageHarness(controller)
  stage.update(controller.state)
  const profile = { 'font-missing': 'warning' } as PreflightProfileInput & { 'font-missing': 'warning' | 'error' }
  stage.profile = profile
  await Bun.sleep(0)
  const before = clears()

  profile['font-missing'] = 'error'
  stage.profile = profile
  await Bun.sleep(0)

  expect(clears()).toBe(before + 1)
})

test('a stage rebuilds its frames when followLinks is set or cleared, not when its policy changes', async () => {
  const { stageFrameOptions } = await import('./stage-property-accessors.ts')
  const { linkTokenFor } = await import('./follow-links-property.ts')
  const stage = unconstructed(SegnaviaStage.prototype)
  let rebuilds = 0
  Object.defineProperty(stage, 'rebuildFrames', { value: () => rebuilds++ })
  const controller = new DeckController({ hash: null, persist: false })
  const token = () => stageFrameOptions(stage, controller).linkToken
  expect(token()).toBeUndefined()
  controller.followLinks = { protocols: ['https:'] }
  expect(token()).toBe(linkTokenFor(controller))
  stage.followLinks = { protocols: ['https:'] }
  expect(token()).toBe(linkTokenFor(stage))
  stage.followLinks = { protocols: ['mailto:'] }
  expect(rebuilds).toBe(1)
  stage.followLinks = undefined
  expect(rebuilds).toBe(2)
  expect(token()).toBe(linkTokenFor(controller))
})

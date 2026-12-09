import { afterAll, expect, test } from 'bun:test'
import { Deck, Page, type SlotsOptions } from '@segnavia/format'
import { resolvePageHtml, SlotFillRefusedError } from '@segnavia/html'
import { expandFramePage } from './motif-expansion.ts'

class TestElement extends EventTarget {}
Object.assign(globalThis, {
  HTMLElement: TestElement,
  ResizeObserver: class {
    observe() {}
    disconnect() {}
  },
  matchMedia: () => ({ matches: false }),
})

const { SegnaviaStage } = await import('./stage.ts')
const { SegnaviaPage } = await import('./page.ts')
const { SegnaviaPaper } = await import('./paper.ts')
const { installThumbnailSlotTestGlobals, thumbnailHarness } = await import('./thumbnail-slot.test-helper.ts')
const restoreThumbnailSlotTestGlobals = installThumbnailSlotTestGlobals()
afterAll(restoreThumbnailSlotTestGlobals)
const writeDocument = (SegnaviaPage.prototype as unknown as { writeDocument(iframe: HTMLIFrameElement, srcdoc: string): void })
  .writeDocument
const resetDocumentReadiness = (SegnaviaPage.prototype as unknown as { resetDocumentReadiness(): void }).resetDocumentReadiness
const loadPageValue = (SegnaviaPage.prototype as unknown as { loadValue(page: Page): void }).loadValue

function pageFrame() {
  return { srcdoc: '', addEventListener() {} }
}

test('page fast path and expanded print path refuse the same reserved motif placement', async () => {
  const iframe = { srcdoc: '' }
  const errors: Error[] = []
  const pageElement = {
    isConnected: true,
    loadGeneration: 0,
    slotPreparation: undefined,
    cancelSelectionRequests() {},
    cancelSlotPreparation: (SegnaviaPage.prototype as unknown as { cancelSlotPreparation(): void }).cancelSlotPreparation,
    releaseFrame: (SegnaviaPage.prototype as unknown as { releaseFrame(): number }).releaseFrame,
    mount: () => iframe,
    querySelector: () => iframe,
    fit() {},
    dispatchEvent(event: ErrorEvent) {
      if (event.type === 'error') errors.push(event.error)
      return true
    },
    load: (SegnaviaPage.prototype as unknown as { load(input: unknown): void }).load,
    loadValue: loadPageValue,
  }
  const page = Page.parse({ html: '<div DATA-MOTIF=segnavia:folio></div>' })
  pageElement.load({ type: 'document', kind: 'page', children: [{ type: 'page', body: page.body }] })
  expect(iframe.srcdoc).toBe('')
  expect(errors).toHaveLength(1)

  let expanded: Error | undefined
  try {
    await expandFramePage(resolvePageHtml(page), undefined, new AbortController().signal)
  } catch (error) {
    expanded = error as Error
  }
  expect(errors[0]?.message).toBe(expanded?.message)
})

test('page reports a style compile refusal without writing a partial frame', () => {
  const iframe = { srcdoc: '' }
  const errors: Error[] = []
  const pageElement = {
    isConnected: true,
    loadGeneration: 0,
    slotPreparation: undefined,
    cancelSelectionRequests() {},
    cancelSlotPreparation: (SegnaviaPage.prototype as unknown as { cancelSlotPreparation(): void }).cancelSlotPreparation,
    releaseFrame: (SegnaviaPage.prototype as unknown as { releaseFrame(): number }).releaseFrame,
    mount: () => iframe,
    querySelector: () => iframe,
    fit() {},
    dispatchEvent(event: ErrorEvent) {
      if (event.type === 'error') errors.push(event.error)
      return true
    },
  }
  loadPageValue.call(
    pageElement,
    Page.parse({ html: '<p>Body</p>', style: { textStyles: { body: { kind: 'paragraph', basedOn: 'missing' } } } }),
  )
  expect(iframe.srcdoc).toBe('')
  expect(errors).toHaveLength(1)
  expect(errors[0]?.message).toContain('textStyles.body.basedOn')
  expect(errors[0]?.message).toContain('clear this refusal')
})

test('page keeps authored HTML and reports a refused fill for a scripted item', () => {
  let iframe = pageFrame()
  const errors: Error[] = []
  const page = {
    isConnected: true,
    loadGeneration: 0,
    slotPreparation: undefined,
    slotOptions: { fill: { id: 'x', values: { name: 'Filled' } } } as SlotsOptions,
    cancelSelectionRequests() {},
    cancelPostedSelectionRequests() {},
    cancelSlotPreparation: (SegnaviaPage.prototype as unknown as { cancelSlotPreparation(): void }).cancelSlotPreparation,
    releaseFrame: (SegnaviaPage.prototype as unknown as { releaseFrame(): number }).releaseFrame,
    resetDocumentReadiness,
    writeDocument,
    mount() {
      iframe = pageFrame()
      return iframe
    },
    querySelector: () => iframe,
    fit() {},
    dispatchEvent(event: ErrorEvent) {
      if (event.type === 'error') errors.push(event.error)
      return true
    },
    load: (SegnaviaPage.prototype as unknown as { load(input: unknown): void }).load,
    loadValue: loadPageValue,
  }
  page.load({
    type: 'document',
    kind: 'page',
    settings: { scripts: 'sandboxed' },
    data: { slots: [{ key: 'name', label: 'Name', type: 'text' }] },
    children: [{ type: 'page', body: { html: '<p data-slot-value="name">Authored</p>' } }],
  })
  expect(iframe.srcdoc).toContain('Authored')
  expect(iframe.srcdoc).not.toContain('Filled')
  expect(errors).toHaveLength(1)
  expect(errors[0]).toBeInstanceOf(SlotFillRefusedError)
})

test('page expands a data-free motif before refusing a scripted page fill without showing author HTML', async () => {
  const iframe = pageFrame()
  const errors: Error[] = []
  const page = {
    isConnected: true,
    loadGeneration: 0,
    slotPreparation: undefined,
    slotOptions: { fill: { id: 'x', values: { name: 'Filled' } } } as SlotsOptions,
    motifOptions: {
      source: {
        motif: async () => ({
          key: 'held',
          revision: '1',
          label: 'Held',
          fields: [],
          versions: [{ lang: 'en', html: '<b>Motif</b>' }],
          fonts: [],
        }),
      },
    },
    cancelSelectionRequests() {},
    cancelPostedSelectionRequests() {},
    cancelSlotPreparation: (SegnaviaPage.prototype as unknown as { cancelSlotPreparation(): void }).cancelSlotPreparation,
    releaseFrame: (SegnaviaPage.prototype as unknown as { releaseFrame(): number }).releaseFrame,
    resetDocumentReadiness,
    writeDocument,
    mount: () => iframe,
    querySelector: () => iframe,
    fit() {},
    dispatchEvent(event: ErrorEvent) {
      if (event.type === 'error') errors.push(event.error)
      return true
    },
    load: (SegnaviaPage.prototype as unknown as { load(input: unknown): void }).load,
    loadValue: loadPageValue,
  }
  page.load({
    type: 'document',
    kind: 'page',
    settings: { lang: 'en', scripts: 'sandboxed' },
    data: { slots: [{ key: 'name', label: 'Name', type: 'text' }] },
    children: [{ type: 'page', body: { html: '<main data-motif="held"><i>Authored</i></main><p data-slot-value="name"></p>' } }],
  })
  expect(iframe.srcdoc).toBe('')
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(iframe.srcdoc).toBe('')
  expect(errors[0]).toBeInstanceOf(SlotFillRefusedError)
})

test('page assigns a motif-expanded document once expansion succeeds', async () => {
  const iframe = pageFrame()
  const page = {
    isConnected: true,
    loadGeneration: 0,
    slotPreparation: undefined,
    motifOptions: {
      source: {
        motif: async () => ({
          key: 'held',
          revision: '1',
          label: 'Held',
          fields: [],
          versions: [{ lang: 'en', html: '<b>Motif</b>' }],
          fonts: [],
        }),
      },
    },
    cancelSelectionRequests() {},
    cancelPostedSelectionRequests() {},
    cancelSlotPreparation: (SegnaviaPage.prototype as unknown as { cancelSlotPreparation(): void }).cancelSlotPreparation,
    releaseFrame: (SegnaviaPage.prototype as unknown as { releaseFrame(): number }).releaseFrame,
    resetDocumentReadiness,
    writeDocument,
    mount: () => iframe,
    querySelector: () => iframe,
    fit() {},
    dispatchEvent() {
      return true
    },
    load: (SegnaviaPage.prototype as unknown as { load(input: unknown): void }).load,
    loadValue: loadPageValue,
  }
  page.load({
    type: 'document',
    kind: 'page',
    settings: { lang: 'en', scripts: 'sandboxed' },
    children: [{ type: 'page', body: { html: '<main data-motif="held">Authored</main>' } }],
  })
  expect(iframe.srcdoc).toBe('')
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(iframe.srcdoc).toContain('<main data-motif="held" lang="en" dir="ltr"><b>Motif</b></main>')
  expect(iframe.srcdoc).not.toContain('Authored')
})

test('paper expands data-free motifs before refusing scripted fills and keeps only placeholder geometry', async () => {
  const errors: Error[] = []
  let placeholders = 0
  let paints = 0
  const pages = [
    {
      html: '<main data-motif="held"></main><p data-slot-value="name"></p>',
      lang: 'en',
      scripts: 'sandboxed' as const,
      slots: [{ key: 'name', label: 'Name', type: 'text' as const }],
    },
  ]
  const paper = {
    isConnected: true,
    pages,
    imposition: {},
    imposed: {},
    slotGeneration: 0,
    slotPreparation: undefined,
    resolvedSlots: undefined,
    resolvedGeneration: 0,
    slotOptions: { fill: { id: 'x', values: { name: 'Filled' } } } as SlotsOptions,
    motifOptions: {
      source: {
        motif: async () => ({
          key: 'held',
          revision: '1',
          label: 'Held',
          fields: [],
          versions: [{ lang: 'en', html: '<b>Motif</b>' }],
          fonts: [],
        }),
      },
    },
    cancelSlotPreparation: (SegnaviaPaper.prototype as unknown as { cancelSlotPreparation(): void }).cancelSlotPreparation,
    paintPlaceholder() {
      placeholders++
    },
    paintResolved() {
      paints++
    },
    dispatchEvent(event: ErrorEvent) {
      if (event.type === 'error') errors.push(event.error)
      return true
    },
    paint: (SegnaviaPaper.prototype as unknown as { paint(): void }).paint,
  }
  paper.paint()
  expect(placeholders).toBe(1)
  expect(paints).toBe(0)
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(paints).toBe(0)
  expect(errors[0]).toBeInstanceOf(SlotFillRefusedError)
})

test('deck thumbnail keeps authored content and reports a refused fill for a scripted deck', async () => {
  const deck = scriptedDeck()
  const { thumbnail, viewport, errors } = thumbnailHarness(deck, { fill: { id: 'x', values: { name: 'Filled' } } })
  await thumbnail.mount()
  expect(viewport.querySelector('iframe')?.srcdoc).toContain('Authored')
  expect(viewport.querySelector('iframe')?.srcdoc).not.toContain('Filled')
  expect(errors[0]).toBeInstanceOf(SlotFillRefusedError)
})

test('stage renders authored content and reports a refused fill for a scripted deck', () => {
  const deck = scriptedDeck()
  const state = { deck, content: deck.slides[0]?.content, index: 0, playing: false, word: null, shown: null, direction: 'ltr' }
  const rendered: Array<{ content: { html: string } }> = []
  const errors: Error[] = []
  const stage = {
    isConnected: true,
    slotPreparation: undefined,
    cancelSlotPreparation: (SegnaviaStage.prototype as unknown as { cancelSlotPreparation(): void }).cancelSlotPreparation,
    slotDeck: null,
    slotGeneration: 0,
    resolvedSlots: undefined,
    slotOptions: { fill: { id: 'x', values: { name: 'Filled' } } } as SlotsOptions,
    attached: { state },
    pool: {
      clear() {},
      update(value: { content: { html: string } }) {
        rendered.push(value)
      },
    },
    style: { setProperty() {} },
    dataset: {},
    authoringRefusesScripts: false,
    css: '',
    cspExtra: '',
    frameTitle: () => '',
    room: {},
    querySelector: () => null,
    dispatchEvent(event: ErrorEvent) {
      if (event.type === 'error') errors.push(event.error)
      return true
    },
    update: (SegnaviaStage.prototype as unknown as { update(state: unknown): void }).update,
  }
  stage.update(state)
  expect(rendered[0]?.content.html).toContain('Authored')
  expect(rendered[0]?.content.html).not.toContain('Filled')
  expect(errors[0]).toBeInstanceOf(SlotFillRefusedError)
})

function scriptedDeck() {
  return Deck.parse({
    title: 'Slots',
    scripts: 'sandboxed',
    slots: [{ key: 'name', label: 'Name', type: 'text' }],
    slides: [{ id: 'one', content: { kind: 'html', html: '<p data-slot-value="name">Authored</p>' } }],
  })
}

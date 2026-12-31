import { expect, test } from 'bun:test'
import { type DeckState, initialDeckState } from './controller-types.ts'
import { DeckPlaybackState } from './deck-playback-state.ts'
import { ELEMENT_PROPERTIES, upgradeProperties } from './element-properties.ts'

const HTMLElementBase = globalThis.HTMLElement ?? class {}
let trackPrototype: object | null = null
let railPrototype: object | null = null

class ValueElement extends HTMLElementBase {
  private current = 0
  applied = 0

  get value(): number {
    return this.current
  }

  set value(value: number) {
    if (value < 0) throw new RangeError('The value must not be negative.')
    this.current = value
    this.applied++
  }
}

const settle = () => new Promise<void>((resolve) => queueMicrotask(resolve))

test('replay runs after the scheduling call, not during it', async () => {
  const element = new ValueElement()
  Object.defineProperty(element, 'value', { configurable: true, value: 4, writable: true })
  upgradeProperties(element)
  expect(Object.hasOwn(element, 'value')).toBeTrue()
  expect(element.applied).toBe(0)
  await settle()
  expect(element.value).toBe(4)
  expect(Object.hasOwn(element, 'value')).toBeFalse()
})

test('a late own-property set wins before replay', async () => {
  const element = new ValueElement()
  Object.defineProperty(element, 'value', { configurable: true, value: 1, writable: true })
  upgradeProperties(element)
  element.value = 5
  await settle()
  expect(element.value).toBe(5)
})

test('a throwing setter is reported and remaining properties replay', async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'reportError')
  const reported: unknown[] = []
  Object.defineProperty(globalThis, 'reportError', { configurable: true, value: (error: unknown) => reported.push(error) })
  try {
    const element = new ValueElement() as ValueElement & { other: number }
    Object.defineProperty(ValueElement.prototype, 'other', {
      configurable: true,
      set(this: { applied: number }) {
        this.applied++
      },
    })
    Object.defineProperty(element, 'value', { configurable: true, value: -1, writable: true })
    Object.defineProperty(element, 'other', { configurable: true, value: 2, writable: true })
    upgradeProperties(element)
    await settle()
    expect(reported).toHaveLength(1)
    expect(reported[0]).toBeInstanceOf(RangeError)
    expect(element.applied).toBe(1)
  } finally {
    Reflect.deleteProperty(ValueElement.prototype, 'other')
    if (previous) Object.defineProperty(globalThis, 'reportError', previous)
    else Reflect.deleteProperty(globalThis, 'reportError')
  }
})

test('only setters defined by the element classes replay', async () => {
  const element = Object.assign(new ValueElement(), { other: 3, title: 'native' })
  upgradeProperties(element)
  await settle()
  expect(element.other).toBe(3)
  expect(Object.hasOwn(element, 'other')).toBeTrue()
  expect(Object.hasOwn(element, 'title')).toBeTrue()
})

test('scheduling twice replays once', async () => {
  const element = new ValueElement()
  Object.defineProperty(element, 'value', { configurable: true, value: 4, writable: true })
  upgradeProperties(element)
  upgradeProperties(element)
  await settle()
  expect(element.applied).toBe(1)
})

test('every declared property is an accessor on its element prototype', async () => {
  // Per-class upgrade tests require a real browser because these elements build shadow DOM and frames; they belong to the browser check.
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'HTMLElement')
  Object.defineProperty(globalThis, 'HTMLElement', {
    configurable: true,
    value: class HTMLElement extends EventTarget {
      attachShadow() {
        return { append() {} }
      }
    },
  })
  try {
    const [
      stage,
      thumbnail,
      board,
      boardList,
      boardToolbar,
      page,
      printedPages,
      paper,
      document,
      book,
      mediaElements,
      player,
      refusal,
      controls,
      caption,
      rail,
      paperPicker,
      itemSettings,
    ] = await Promise.all([
      import('./stage.ts'),
      import('./thumbnail.ts'),
      import('./board.ts'),
      import('./board-list.ts'),
      import('./board-toolbar.ts'),
      import('./page.ts'),
      import('./printed-pages.ts'),
      import('./paper.ts'),
      import('./document.ts'),
      import('./book.ts'),
      import('./media-elements.ts'),
      import('./player.ts'),
      import('./refusal.ts'),
      import('./controls.ts'),
      import('./caption.ts'),
      import('./rail.ts'),
      import('./paper-picker.ts'),
      import('./item-settings-element.ts'),
    ])
    const classes: Record<string, { prototype: object }> = {
      stage: stage.SegnaviaStage,
      thumbnail: thumbnail.SegnaviaThumbnail,
      board: board.SegnaviaBoard,
      boardList: boardList.SegnaviaBoardList,
      boardToolbar: boardToolbar.SegnaviaBoardToolbar,
      page: page.SegnaviaPage,
      printedPages: printedPages.SegnaviaPrintedPages,
      paper: paper.SegnaviaPaper,
      document: document.SegnaviaDocument,
      book: book.SegnaviaBook,
      image: mediaElements.SegnaviaImage,
      sound: mediaElements.SegnaviaSound,
      player: player.SegnaviaPlayer,
      refusal: refusal.SegnaviaRefusal,
      play: controls.SegnaviaPlay,
      step: controls.SegnaviaStep,
      track: controls.SegnaviaTrack,
      counter: controls.SegnaviaCounter,
      time: controls.SegnaviaTime,
      mute: controls.SegnaviaMute,
      captions: controls.SegnaviaCaptions,
      caption: caption.SegnaviaCaption,
      notes: caption.SegnaviaNotes,
      device: controls.SegnaviaDevice,
      fullscreen: controls.SegnaviaFullscreen,
      rail: rail.SegnaviaRail,
      paperPicker: paperPicker.SegnaviaPaperPicker,
      itemSettings: itemSettings.SegnaviaItemSettings,
    }
    trackPrototype = controls.SegnaviaTrack.prototype
    railPrototype = rail.SegnaviaRail.prototype
    for (const [key, descriptor] of Object.entries(ELEMENT_PROPERTIES)) {
      for (const property of descriptor.properties) {
        let prototype: object | null = classes[key]?.prototype ?? null
        let accessor: PropertyDescriptor | undefined
        while (prototype && !accessor) {
          accessor = Object.getOwnPropertyDescriptor(prototype, property)
          prototype = Object.getPrototypeOf(prototype)
        }
        expect(accessor?.set, `${descriptor.tag}.${property}`).toBeFunction()
      }
    }
    const freshStage = Object.create(stage.SegnaviaStage.prototype) as InstanceType<typeof stage.SegnaviaStage>
    expect({
      css: freshStage.css,
      cspExtra: freshStage.cspExtra,
      origins: [...freshStage.origins],
      bridgeReadyTimeoutMs: freshStage.bridgeReadyTimeoutMs,
      frameTitle: freshStage.frameTitle('Deck', 2),
    }).toEqual({ css: '', cspExtra: '', origins: [], bridgeReadyTimeoutMs: 10_000, frameTitle: 'Deck — slide 2' })
  } finally {
    if (previous) Object.defineProperty(globalThis, 'HTMLElement', previous)
    else Reflect.deleteProperty(globalThis, 'HTMLElement')
  }
})

test('a continuous deck track renders segments beyond the furthest reach as locked', () => {
  const slides = [
    { id: 'a', content: { kind: 'html' as const, html: '' }, holdMs: 100 },
    { id: 'b', content: { kind: 'html' as const, html: '' }, holdMs: 200 },
    { id: 'c', content: { kind: 'html' as const, html: '' }, holdMs: 300 },
  ]
  const playbackState = new DeckPlaybackState().read({
    ...initialDeckState(),
    deck: { slides },
    slide: slides[1],
    index: 1,
    playback: 'continuous',
    totalMs: 600,
    seek: 'furthest',
    watched: { ms: 0, share: 0, reach: { index: 1, ms: 50 }, complete: false },
  } as unknown as DeckState)
  const segmentParts = slides.map(() => new Set<string>())
  const fillParts = slides.map(() => new Set<string>())
  const part = (names: Set<string>) => ({ toggle: (name: string, force: boolean) => (force ? names.add(name) : names.delete(name)) })
  const segments = slides.map((_, index) => ({
    dataset: {} as Record<string, string>,
    part: part(segmentParts[index] as Set<string>),
    querySelector: () => ({ part: part(fillParts[index] as Set<string>) }),
    style: { setProperty() {} },
  }))
  const items = segments.map((segment, index) => ({ dataset: { go: String(index) }, querySelector: () => segment }))
  const list = { querySelectorAll: () => items }
  const renderer = trackPrototype as {
    renderContinuousSegments(list: unknown, state: typeof playbackState): void
    syncSegmentStateParts(segment: unknown, state: string, continuous: boolean): void
  }

  renderer.renderContinuousSegments.call({ syncSegmentStateParts: renderer.syncSegmentStateParts }, list, playbackState)

  expect(segments.map((segment) => segment.dataset.state)).toEqual(['done', 'current', 'locked'])
  expect(segmentParts.map((names) => [...names])).toEqual([
    ['segment-continuous'],
    ['segment-continuous'],
    ['segment-locked', 'segment-continuous'],
  ])
  expect(fillParts.map((names) => [...names])).toEqual([['segment-fill-done'], ['segment-fill-current'], []])
})

test('a segmented deck track keeps every segment state part in sync', () => {
  const slides = ['a', 'b', 'c', 'd'].map((id) => ({ id, content: { kind: 'html' as const, html: '' } }))
  const state = {
    ...initialDeckState(),
    deck: { slides },
    slide: slides[1],
    index: 1,
    seek: 'furthest',
    watched: { ms: 0, share: 0, reach: { index: 2, ms: 0 }, complete: false },
  } as unknown as DeckState
  const segmentParts = slides.map(() => new Set<string>())
  const fillParts = slides.map(() => new Set<string>())
  const part = (names: Set<string>) => ({ toggle: (name: string, force: boolean) => (force ? names.add(name) : names.delete(name)) })
  const segments = slides.map((_, index) => ({
    dataset: { go: String(index) } as Record<string, string>,
    part: part(segmentParts[index] as Set<string>),
    querySelector: () => ({ part: part(fillParts[index] as Set<string>) }),
    style: { setProperty() {} },
  }))
  const renderer = trackPrototype as {
    renderSegments(list: unknown, state: unknown, continuous: boolean): void
    syncSegmentStateParts(segment: unknown, state: string, continuous: boolean): void
  }

  renderer.renderSegments.call(
    { deckController: { state }, syncSegmentStateParts: renderer.syncSegmentStateParts },
    { querySelectorAll: () => segments },
    {},
    false,
  )

  expect(segments.map((segment) => segment.dataset.state)).toEqual(['done', 'current', 'upcoming', 'locked'])
  expect(segmentParts.map((names) => [...names])).toEqual([[], [], [], ['segment-locked']])
  expect(fillParts.map((names) => [...names])).toEqual([['segment-fill-done'], ['segment-fill-current'], [], []])
})

test('a segmented deck track slider labels titled and untitled current slides', () => {
  const slides = [
    { id: 'a', title: 'Intro', content: { kind: 'html' as const, html: '' } },
    { id: 'b', content: { kind: 'html' as const, html: '' } },
  ]
  const attributes: Record<string, string> = {}
  const list = {
    tabIndex: -1,
    setAttribute(name: string, value: string) {
      attributes[name] = value
    },
  }
  const renderer = trackPrototype as {
    configureAccessibility(list: unknown, state: unknown, continuous: boolean): void
  }
  const labels = {
    slides: 'Slides',
    slide: (number: number, total: number, title?: string) => (title ? `${title}, ${number}/${total}` : `${number}/${total}`),
  }
  const playback = new DeckPlaybackState()
  const state = { ...initialDeckState(), deck: { slides }, slide: slides[0], index: 0 } as unknown as DeckState

  renderer.configureAccessibility.call({ labels }, list, playback.read(state), false)
  expect(attributes).toEqual({
    'aria-label': 'Slides',
    role: 'slider',
    'aria-valuemin': '1',
    'aria-valuemax': '2',
    'aria-valuenow': '1',
    'aria-valuetext': 'Intro, 1/2',
  })
  expect(list.tabIndex).toBe(0)

  renderer.configureAccessibility.call({ labels }, list, playback.read({ ...state, slide: slides[1] ?? null, index: 1 }), false)
  expect(attributes['aria-valuetext']).toBe('2/2')
})

test('the rail labels titled and untitled slides', () => {
  const slides = [
    { id: 'a', title: 'Intro', content: { kind: 'html' as const, html: '' } },
    { id: 'b', content: { kind: 'html' as const, html: '' } },
  ]
  const labels: string[] = []
  const items = slides.map((slide, index) => {
    const number = { textContent: '' }
    const button = {
      dataset: {} as Record<string, string>,
      querySelector: () => number,
      setAttribute(name: string, value: string) {
        if (name === 'aria-label') labels[index] = value
      },
    }
    return { dataset: { slideId: slide.id }, querySelector: () => button }
  })
  const list = {
    querySelectorAll: () => items,
    insertBefore() {},
  }
  const renderer = railPrototype as { reconcile(state: DeckState): void }

  renderer.reconcile.call(
    {
      root: { querySelector: () => list },
      labels: { slide: (number: number, total: number, title?: string) => (title ? `${title}, ${number}/${total}` : `${number}/${total}`) },
      decorateSlideSettings() {},
      decorateItemSettings() {},
      reorder: { sync() {} },
    },
    { ...initialDeckState(), deck: { slides }, slide: slides[0], index: 0 } as unknown as DeckState,
  )

  expect(labels).toEqual(['Intro, 1/2', '2/2'])
})

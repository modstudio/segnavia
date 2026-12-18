import { expect, test } from 'bun:test'
import {
  composedViewportStyle,
  correctedWindowSpacer,
  createWindowView,
  flowOpeningWindows,
  followingWindowContent,
  measureWindowBoundaries,
  openingDestination,
  placeWindowDestination,
  positionWindowClone,
  windowBoundaryPlacements,
  windowContentTop,
  windowDestination,
  windowOpens,
  windowPlacementKinds,
  windowSpacerOffset,
  windowSpacerProperties,
} from './composer-window-placement.ts'

class PlacementElement {
  readonly attributes = new Map<string, string>()
  readonly children: PlacementElement[] = []
  readonly style = { cssText: '', position: '', visibility: '', insetBlockStart: '', insetInlineStart: '', inlineSize: '' }
  readonly tagName: string
  readonly top: number

  constructor(tagName: string, attributes: Record<string, string> = {}, top = 0) {
    this.tagName = tagName
    this.top = top
    for (const [name, value] of Object.entries(attributes)) this.attributes.set(name, value)
  }

  get id(): string {
    return this.getAttribute('id') ?? ''
  }

  set id(value: string) {
    this.setAttribute('id', value)
  }

  readonly classList = {
    contains: (name: string): boolean => (this.getAttribute('class') ?? '').split(' ').includes(name),
  }

  cloneNode(): PlacementElement {
    return new PlacementElement(this.tagName, Object.fromEntries(this.attributes), this.top)
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value)
  }

  hasAttribute(name: string): boolean {
    return this.attributes.has(name)
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name)
  }

  prepend(child: PlacementElement): void {
    this.children.unshift(child)
  }

  getBoundingClientRect(): { top: number } {
    return { top: this.top }
  }
}

const boundary = (id: string): PlacementElement => new PlacementElement('SPAN', { id, class: 'segnavia-section-boundary' })

test('a window view is size-contained so print cannot fragment it again', () => {
  const view = createWindowView(
    { createElement: (tag: string) => new PlacementElement(tag) },
    { start: 120, end: 840, flow: 'body', top: 0, column: 0, columns: 1 },
    { width: 500, gap: 0 },
  )
  expect(composedViewportStyle().split(';')).toContain('contain:size')
  expect(view.style.cssText.startsWith(composedViewportStyle())).toBe(true)
  expect(view.style.cssText).toContain('block-size:720px')
})

test('an author column window includes its painted offset', () => {
  const view = createWindowView(
    { createElement: (tag: string) => new PlacementElement(tag) },
    { start: 0, end: 100, flow: 'body', top: 0, column: 1, columns: 2 },
    { width: 200, gap: 20, offset: 35 },
  )
  expect(view.style.cssText).toContain('inset-inline-start:255px')
})

test('an author column clone shifts opposite its painted offset', () => {
  const clone = new PlacementElement('SECTION')
  positionWindowClone(clone, 120, 500, 35)
  expect(clone.style).toMatchObject({ insetBlockStart: '-120px', insetInlineStart: '-35px' })
})

test('a window keeps its first block at its galley offset', () => {
  expect(correctedWindowSpacer(24, 30, 30)).toBe(24)
})

test('a window spacer accounts for a collapsed descendant margin', () => {
  expect(correctedWindowSpacer(24, 30, 46)).toBe(8)
  expect(correctedWindowSpacer(16, 16, 32.01)).toBeCloseTo(-0.01)
})

test('a window can pull its first block up to its galley content', () => {
  expect(correctedWindowSpacer(0, 6, 24)).toBe(-18)
})

test('a window spacer carries a signed offset in padding or margin', () => {
  expect(windowSpacerProperties(18)).toEqual({ paddingBlockStart: 18, marginBlockEnd: 0 })
  expect(windowSpacerProperties(0)).toEqual({ paddingBlockStart: 0, marginBlockEnd: 0 })
  expect(windowSpacerProperties(-18)).toEqual({ paddingBlockStart: 0, marginBlockEnd: -18 })
})

test('a window spacer round trips its signed offset', () => {
  for (const offset of [18, 0, -18]) {
    const properties = windowSpacerProperties(offset)
    expect(windowSpacerOffset(properties.paddingBlockStart, properties.marginBlockEnd)).toBe(offset)
  }
})

test('window content top is measured from the flow origin', () => {
  expect(windowContentTop(42, 24)).toBe(18)
})

test('a boundary opens at the next content block', () => {
  expect(followingWindowContent(['content', 'boundary', 'ignored', 'boundary', 'note', 'content'], 1)).toBe(5)
})

test('a trailing boundary has no content anchor', () => {
  expect(followingWindowContent(['content', 'boundary', 'ignored'], 1)).toBeUndefined()
})

test('the first planned window opens a flow even after a notes-only opening page', () => {
  const openings = flowOpeningWindows({
    pages: [{ windows: [] }, { windows: [{ flow: 'chapter' }] }, { windows: [{ flow: 'chapter' }, { flow: 'appendix' }] }],
  })
  expect(openings).toEqual({ chapter: { page: 1, window: 0 }, appendix: { page: 2, window: 1 } })
  expect(windowOpens(openings, 'chapter', 1, 0)).toBeTrue()
  expect(windowOpens(openings, 'chapter', 0, 0)).toBeFalse()
})

test('placement kinds preserve side notes without making them boundary anchors', () => {
  const children = [
    boundary('section'),
    new PlacementElement('ASIDE', { 'data-side-note': '' }),
    new PlacementElement('STYLE'),
    new PlacementElement('P'),
  ]
  expect(windowPlacementKinds(children, 'segnavia-section-boundary')).toEqual(['boundary', 'note', 'ignored', 'content'])
})

test('boundary placement follows its content anchor into exactly one window', () => {
  const section = boundary('section')
  const anchor = new PlacementElement('P', {}, 130)
  const children = [section, anchor]
  let measurements = 0
  const measured = measureWindowBoundaries(children, { origin: 10, boundaryClass: 'segnavia-section-boundary' }, () => {
    measurements += 1
    return [{ top: 120 }]
  })

  expect(windowBoundaryPlacements(measured, { start: 100, end: 140 }).byAnchor[1]).toHaveLength(1)
  expect(windowBoundaryPlacements(measured, { start: 121, end: 140 }).byAnchor[1]).toBeUndefined()
  expect(windowBoundaryPlacements(measured, { start: 80, end: 120 }).byAnchor[1]).toBeUndefined()
  expect(measurements).toBe(1)
})

test('a trailing boundary keeps its own extent behavior', () => {
  const measured = measureWindowBoundaries(
    [new PlacementElement('P'), boundary('section')],
    { origin: 0, boundaryClass: 'segnavia-section-boundary' },
    () => [],
  )
  expect(measured.anchored[1]).toBeUndefined()
})

test('an opening destination stays on the clone only when its box starts at the window top', () => {
  expect(openingDestination(true, 0)).toBe('clone')
  expect(openingDestination(true, 1)).toBe('marker')
  expect(openingDestination(false, 0)).toBe('none')
})

test('an opening window with leading space moves its flow id to a destination covering the window', () => {
  const clone = new PlacementElement('SECTION', { id: 'chapter' })
  placeWindowDestination(
    clone,
    { kind: 'marker', start: 116, size: 480 },
    {
      createElement: (tag: string) => new PlacementElement(tag.toUpperCase()),
    },
  )
  expect(clone.getAttribute('id')).toBeNull()
  expect(clone.children).toHaveLength(1)
  expect(clone.children[0]?.getAttribute('id')).toBe('chapter')
  expect(clone.children[0]?.getAttribute('aria-hidden')).toBe('true')
  expect(clone.children[0]?.style.cssText.split(';')).toEqual([
    'position:absolute',
    'inset-block-start:116px',
    'inline-size:0',
    'block-size:480px',
    'pointer-events:none',
  ])
})

test('a clone without a flow id gets no destination', () => {
  const clone = new PlacementElement('SECTION')
  placeWindowDestination(
    clone,
    { kind: 'marker', start: 0, size: 480 },
    {
      createElement: (tag: string) => new PlacementElement(tag.toUpperCase()),
    },
  )
  expect(clone.children).toHaveLength(0)
})

test('an opening clone at the window top keeps its flow id without adding a marker', () => {
  const clone = new PlacementElement('SECTION', { id: 'chapter' })
  placeWindowDestination(
    clone,
    { kind: 'clone', start: 0, size: 480 },
    {
      createElement: (tag: string) => new PlacementElement(tag.toUpperCase()),
    },
  )
  expect(clone.getAttribute('id')).toBe('chapter')
  expect(clone.children).toHaveLength(0)
})

test('a non-opening clone drops its flow id without adding a destination', () => {
  const clone = new PlacementElement('SECTION', { id: 'chapter' })
  placeWindowDestination(
    clone,
    { kind: 'none', start: 0, size: 480 },
    {
      createElement: (tag: string) => new PlacementElement(tag.toUpperCase()),
    },
  )
  expect(clone.getAttribute('id')).toBeNull()
  expect(clone.children).toHaveLength(0)
})

test('a window destination starts at the window start less the flow border and spans the window', () => {
  expect(windowDestination(true, { start: 120, end: 600 }, '4px')).toEqual({ kind: 'marker', start: 116, size: 480 })
  expect(windowDestination(true, { start: 0, end: 300 }, '')).toEqual({ kind: 'clone', start: 0, size: 300 })
  expect(windowDestination(false, { start: 0, end: 300 }, '0px')).toEqual({ kind: 'none', start: 0, size: 300 })
})

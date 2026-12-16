import { expect, test } from 'bun:test'
import {
  correctedWindowSpacer,
  flowOpeningWindows,
  followingWindowContent,
  measureWindowBoundaries,
  placeWindowDestination,
  windowBoundaryPlacements,
  windowContentTop,
  windowPlacementKinds,
  windowSpacerOffset,
  windowSpacerProperties,
} from './composer-window-placement.ts'

class PlacementElement {
  readonly attributes = new Map<string, string>()
  readonly children: PlacementElement[] = []
  readonly style = { cssText: '' }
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

const asChildren = (children: PlacementElement[]): HTMLCollection => children as unknown as HTMLCollection
const boundary = (id: string): PlacementElement =>
  new PlacementElement('SPAN', { id, class: 'segnavia-section-boundary' })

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
})

test('placement kinds preserve side notes without making them boundary anchors', () => {
  const children = asChildren([
    boundary('section'),
    new PlacementElement('ASIDE', { 'data-side-note': '' }),
    new PlacementElement('STYLE'),
    new PlacementElement('P'),
  ])
  expect(windowPlacementKinds(children, 'segnavia-section-boundary')).toEqual(['boundary', 'note', 'ignored', 'content'])
})

test('boundary placement follows its content anchor into exactly one window', () => {
  const section = boundary('section')
  const anchor = new PlacementElement('P', {}, 130)
  const children = asChildren([section, anchor])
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
    asChildren([new PlacementElement('P'), boundary('section')]),
    { origin: 0, boundaryClass: 'segnavia-section-boundary' },
    () => [],
  )
  expect(measured.anchored[1]).toBeUndefined()
})

test('an opening window moves its flow id to a zero-size destination at the supplied inset', () => {
  const clone = new PlacementElement('SECTION', { id: 'chapter' })
  placeWindowDestination(clone as unknown as Element, true, 116, {
    createElement: (tag) => new PlacementElement(tag.toUpperCase()) as unknown as HTMLElement,
  })
  expect(clone.getAttribute('id')).toBeNull()
  expect(clone.children).toHaveLength(1)
  expect(clone.children[0]?.getAttribute('id')).toBe('chapter')
  expect(clone.children[0]?.getAttribute('aria-hidden')).toBe('true')
  expect(clone.children[0]?.style.cssText).toBe('position:absolute;inset-block-start:116px;inline-size:0;block-size:0')
})

test('a clone without a flow id gets no destination', () => {
  const clone = new PlacementElement('SECTION')
  placeWindowDestination(clone as unknown as Element, true, 0, {
    createElement: (tag) => new PlacementElement(tag.toUpperCase()) as unknown as HTMLElement,
  })
  expect(clone.children).toHaveLength(0)
})

test('a non-opening clone drops its flow id without adding a destination', () => {
  const clone = new PlacementElement('SECTION', { id: 'chapter' })
  placeWindowDestination(clone as unknown as Element, false, 0, {
    createElement: (tag) => new PlacementElement(tag.toUpperCase()) as unknown as HTMLElement,
  })
  expect(clone.getAttribute('id')).toBeNull()
  expect(clone.children).toHaveLength(0)
})

import { expect, test } from 'bun:test'
import {
  type AuthorColumnGeometry,
  type AuthorColumnRule,
  authorColumnGeometryForWindow,
  placeColumns,
} from './composer-column-containers.ts'
import { type ColumnRuleWindow, columnRuleSegments, placeColumnRules } from './composer-column-rules.ts'

const rule: AuthorColumnRule = { color: 'rgb(10, 20, 30)', style: 'dashed', width: 2 }
const placement = { gap: 20, offset: 5, width: 90 }
const window = (column: number, columns: number, options: Partial<ColumnRuleWindow> = {}): ColumnRuleWindow => ({
  column,
  columns,
  end: 40,
  flow: 'body',
  start: 0,
  top: 7,
  ...options,
})

test('places rules in both gaps of a three-column row', () => {
  expect(columnRuleSegments([window(0, 3), window(1, 3), window(2, 3)], placement, rule)).toEqual([
    { blockSize: 40, blockStart: 7, inlineStart: 104 },
    { blockSize: 40, blockStart: 7, inlineStart: 214 },
  ])
})

test('places one rule between two columns and uses the tallest window', () => {
  expect(columnRuleSegments([window(0, 2, { end: 30 }), window(1, 2, { end: 55 })], placement, rule)).toEqual([
    { blockSize: 55, blockStart: 7, inlineStart: 104 },
  ])
})

test('omits a rule beside an empty trailing column', () => {
  expect(columnRuleSegments([window(0, 3), window(1, 3)], placement, rule)).toEqual([
    { blockSize: 40, blockStart: 7, inlineStart: 104 },
  ])
})

test('keeps rows split by a spanner separate', () => {
  const windows = [
    window(0, 2, { top: 0 }),
    window(1, 2, { top: 0 }),
    window(0, 1, { top: 40 }),
    window(0, 2, { top: 60 }),
  ]
  expect(columnRuleSegments(windows, placement, rule)).toEqual([{ blockSize: 40, blockStart: 0, inlineStart: 104 }])
})

class FakeElement {
  attributes = new Map<string, string>()
  children: FakeElement[] = []
  style = { cssText: '' }
  ownerDocument: { createElement(tag: string): FakeElement }

  constructor(readonly tag: string, document?: { createElement(tag: string): FakeElement }) {
    this.ownerDocument = document ?? { createElement: (tag) => new FakeElement(tag, this.ownerDocument) }
  }

  append(child: FakeElement) {
    this.children.push(child)
  }

  getAttribute(name: string) {
    return this.attributes.get(name) ?? null
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, value)
  }
}

test('draws one logical border with the author rule for every segment', () => {
  const flow = {
    getAttribute: (name: string) => (name === 'data-segnavia-flow' ? 'body' : null),
    getBoundingClientRect: () => ({ left: 0, right: 200 }),
  } as unknown as Element
  const container = { getBoundingClientRect: () => ({ left: 0, right: 200 }) } as unknown as HTMLElement
  const record = {
    block: {} as Element,
    blockSegment: { top: 0, bottom: 100 },
    children: [],
    columns: 3,
    container,
    flow,
    gap: 20,
    rule,
    scale: 1,
    segments: [{ top: 0, bottom: 100 }],
    width: 90,
  } satisfies AuthorColumnGeometry
  const area = new FakeElement('area')
  const previous = globalThis.getComputedStyle
  globalThis.getComputedStyle = ((element: Element) =>
    element === flow
      ? { direction: 'ltr' }
      : { borderInlineStartWidth: '0px', paddingInlineStart: '0px' }) as typeof getComputedStyle
  try {
    placeColumnRules(
      area,
      { windows: [window(0, 3), window(1, 3), window(2, 3)] },
      { width: 310 },
      { columnGap: 20 },
      [record],
      { geometryForWindow: authorColumnGeometryForWindow, place: placeColumns },
    )
  } finally {
    globalThis.getComputedStyle = previous
  }
  expect(area.children).toHaveLength(2)
  expect(area.children.every((element) => element.attributes.has('data-segnavia-column-rule'))).toBe(true)
  expect(area.children.map((element) => element.style.cssText)).toEqual([
    expect.stringContaining('inset-inline-start:99px'),
    expect.stringContaining('inset-inline-start:209px'),
  ])
  expect(area.children.every((element) => element.style.cssText.includes('border-inline-start:2px dashed rgb(10, 20, 30)'))).toBe(true)
})

test('does not draw page-level columns without an author geometry record', () => {
  const area = new FakeElement('area')
  placeColumnRules(area, { windows: [window(0, 2), window(1, 2)] }, { width: 200 }, { columnGap: 20 }, [], {
    geometryForWindow: authorColumnGeometryForWindow,
    place: placeColumns,
  })
  expect(area.children).toEqual([])
})

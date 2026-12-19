import { expect, test } from 'bun:test'
import type { AuthorColumnRule } from './composer-column-containers.ts'
import { type ColumnRuleFacts, type ColumnRuleWindow, columnRuleSegments, placeColumnRules } from './composer-column-rules.ts'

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
  expect(columnRuleSegments([window(0, 3), window(1, 3)], placement, rule)).toEqual([{ blockSize: 40, blockStart: 7, inlineStart: 104 }])
})

test('keeps one row whose column windows settled at different tops', () => {
  const windows = [window(0, 2, { start: 38, end: 400, top: 38 }), window(1, 2, { start: 400, end: 764, top: 40 })]
  expect(columnRuleSegments(windows, placement, rule)).toEqual([{ blockSize: 366, blockStart: 38, inlineStart: 104 }])
})

test('starts a new row when the column index returns to the first column', () => {
  const windows = [window(0, 2), window(1, 2), window(0, 2, { top: 60 }), window(1, 2, { top: 61 })]
  expect(columnRuleSegments(windows, placement, rule)).toEqual([
    { blockSize: 40, blockStart: 7, inlineStart: 104 },
    { blockSize: 41, blockStart: 60, inlineStart: 104 },
  ])
})

test('ends a row at a window of another column count', () => {
  const windows = [window(0, 2, { top: 0 }), window(1, 2, { top: 0 }), window(0, 1, { top: 40 }), window(0, 2, { top: 60 })]
  expect(columnRuleSegments(windows, placement, rule)).toEqual([{ blockSize: 40, blockStart: 0, inlineStart: 104 }])
})

interface FakeElement {
  attributes: Map<string, string>
  style: { cssText: string }
  setAttribute(name: string, value: string): void
}

function fakeArea() {
  const children: FakeElement[] = []
  const createElement = (): FakeElement => {
    const attributes = new Map<string, string>()
    return { attributes, style: { cssText: '' }, setAttribute: (name, value) => attributes.set(name, value) }
  }
  return { children, area: { append: (child: FakeElement) => children.push(child), ownerDocument: { createElement } } }
}

interface FakeGeometry {
  flow: { getAttribute(name: string): string | null }
  rule?: AuthorColumnRule
  scale: number
}

const bodyFlow = { getAttribute: (name: string) => (name === 'data-segnavia-flow' ? 'body' : null) }

function facts(records: readonly FakeGeometry[]): ColumnRuleFacts<FakeGeometry> {
  return { records, geometryForWindow: (all) => all[0], place: () => placement }
}

test('draws one logical border with the scaled author rule for every segment', () => {
  const { area, children } = fakeArea()
  const windows = [window(0, 3), window(1, 3), window(2, 3)]
  placeColumnRules(area, { windows }, [310, 20], facts([{ flow: bodyFlow, rule, scale: 1.5 }]))

  expect(children.map((element) => element.attributes.has('data-segnavia-column-rule'))).toEqual([true, true])
  const declarations = children.map((element) => element.style.cssText.split(';'))
  expect(declarations.map((list) => list.find((entry) => entry.startsWith('inset-inline-start:')))).toEqual([
    'inset-inline-start:103.5px',
    'inset-inline-start:213.5px',
  ])
  expect(declarations.map((list) => list.find((entry) => entry.startsWith('border-inline-start:')))).toEqual([
    'border-inline-start:3px dashed rgb(10, 20, 30)',
    'border-inline-start:3px dashed rgb(10, 20, 30)',
  ])
})

test('draws nothing for a container without a column rule', () => {
  const { area, children } = fakeArea()
  placeColumnRules(area, { windows: [window(0, 2), window(1, 2)] }, [200, 20], facts([{ flow: bodyFlow, scale: 1 }]))
  expect(children).toEqual([])
})

function flowNamed(name: string): FakeGeometry['flow'] {
  const attributes = new Map([['data-segnavia-flow', name]])
  return { getAttribute: (attribute) => attributes.get(attribute) ?? null }
}

function recordOf(records: readonly FakeGeometry[], flow: FakeGeometry['flow']): FakeGeometry | undefined {
  return records.find((record) => record.flow === flow)
}

function attributedFacts(
  records: readonly FakeGeometry[],
  placements: ReadonlyMap<FakeGeometry, typeof placement>,
): ColumnRuleFacts<FakeGeometry> {
  return {
    records,
    geometryForWindow: (all, flow) => recordOf(all, flow),
    place: (all, flow) => placements.get(recordOf(all, flow) ?? records[0] ?? { flow, scale: 1 }) ?? placement,
  }
}

test('each record draws rules only from the windows attributed to it', () => {
  const { area, children } = fakeArea()
  const sideFlow = flowNamed('side')
  const body: FakeGeometry = { flow: bodyFlow, rule, scale: 1 }
  const side: FakeGeometry = { flow: sideFlow, rule: { ...rule, color: 'blue' }, scale: 1 }
  const windows = [window(0, 2), window(1, 2), window(0, 2, { flow: 'side', top: 300 }), window(1, 2, { flow: 'side', top: 300 })]
  const placements = new Map([
    [body, placement],
    [side, { gap: 10, offset: 0, width: 50 }],
  ])
  placeColumnRules(area, { windows }, [310, 20], attributedFacts([body, side], placements))

  const declarations = children.map((element) => element.style.cssText.split(';'))
  expect(declarations.map((list) => list.filter((entry) => /^(inset-|border-)/.test(entry)))).toEqual([
    ['inset-block-start:7px', 'inset-inline-start:104px', 'border-inline-start:2px dashed rgb(10, 20, 30)'],
    ['inset-block-start:300px', 'inset-inline-start:54px', 'border-inline-start:2px dashed blue'],
  ])
})

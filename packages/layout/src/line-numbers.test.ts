import { describe, expect, test } from 'bun:test'
import type { Measurements, Plan } from '@segnavia/format'
import { evaluateScript } from './evaluate-script.test-helper.ts'
import { layoutScript } from './layout-script.ts'
import { defined, flowingAt } from './layout-test-values.test-helper.ts'
import {
  lineKeyedLabels,
  lineKeyedLabelsScript,
  numberLines,
  resolveMarginSide,
} from './line-numbers.ts'

function fixtures() {
  const blocks = [
    {
      kind: 'heading' as const,
      tag: 'h2',
      position: { chapter: 0, block: 0 },
      lines: [{ top: 0, bottom: 10 }],
      numbered: true as const,
      direction: 'ltr' as const,
    },
    {
      kind: 'text' as const,
      tag: 'p',
      position: { chapter: 0, block: 1 },
      lines: Array.from({ length: 15 }, (_, index) => ({ top: index * 10 + 10, bottom: index * 10 + 20 })),
      numbered: true as const,
      direction: 'ltr' as const,
    },
  ]
  const measurements: Measurements = {
    fits: [],
    properties: [],
    variables: [],
    notes: [],
    parents: {},
    geometry: { notesGap: 0 },
    settings: { rectoOpenings: false, direction: 'ltr' as const, endnotePlacement: 'book' as const },
    flows: [{ id: 'one', kind: 'chapter' as const, blocks }],
  }
  const page = (start: number, end: number, top: number, sectionOpening: boolean): Plan['pages'][number] => ({
    kind: 'body' as const,
    number: 1,
    sequence: 'body' as const,
    flow: 'one',
    role: 'body' as const,
    windows: [{ flow: 'one', start, end, top, column: 0, columns: 1 }],
    notes: [],
    blank: false,
    sectionOpening,
    variables: {},
    parent: 'body',
    face: 'recto' as const,
    side: 'right' as const,
    fingerprint: '',
  })
  const plan: Plan = {
    version: 9,
    fingerprint: '',
    breaks: [],
    pages: [page(0, 80, 0, true), page(80, 170, 0, false)],
    folios: ['1', '2'],
    folioPrints: [true, true],
    numberingTotals: ['2', '2'],
    total: '2',
    documentFolios: ['1', '2'],
    documentTotal: '2',
    recordTotals: {},
    records: {},
  }
  return { measurements, plan }
}

describe('numberLines', () => {
  test('counts text lines across page windows and formats only interval values', async () => {
    const { measurements, plan } = fixtures()
    const settings = {
      interval: 5,
      start: 1,
      restart: 'section' as const,
      area: 'text' as const,
      side: 'outer' as const,
      system: 'hebrew' as const,
    }
    const expected = numberLines(measurements, plan, settings)
    expect(expected).toEqual([
      { page: 0, lines: [{ value: 5, label: 'ה', top: 50, height: 10, column: 0, columns: 1, side: 'right' }] },
      {
        page: 1,
        lines: [
          { value: 10, label: 'י', top: 20, height: 10, column: 0, columns: 1, side: 'right' },
          { value: 15, label: 'טו', top: 70, height: 10, column: 0, columns: 1, side: 'right' },
        ],
      },
    ])
    const embedded = await evaluateScript(layoutScript(), { numberLines })
    expect(embedded.numberLines(measurements, plan, settings)).toEqual(expected)
  })

  test('serialized line-keyed labels match the module', async () => {
    const { measurements, plan } = fixtures()
    const settings = {
      interval: 1,
      start: 1,
      restart: 'never' as const,
      area: 'text' as const,
      side: 'outer' as const,
      system: 'arabic' as const,
    }
    const embedded = await evaluateScript(lineKeyedLabelsScript(), { lineKeyedLabels })
    expect(embedded.lineKeyedLabels(measurements, plan, settings)).toEqual(lineKeyedLabels(measurements, plan, settings))
  })

  test('restarts page counters while never continues across flows', () => {
    const { measurements, plan } = fixtures()
    expect(
      numberLines(measurements, plan, { interval: 1, start: 3, restart: 'page', area: 'text', side: 'start', system: 'arabic' })[1]
        ?.lines[0]?.value,
    ).toBe(3)
    const flow = flowingAt(measurements, 0)
    flow.blocks.push({
      kind: 'text',
      tag: 'p',
      position: { chapter: 1, block: 0 },
      lines: [{ top: 170, bottom: 180 }],
      numbered: true,
      direction: 'ltr',
    })
    measurements.flows.push({
      id: 'two',
      kind: 'chapter',
      blocks: [
        { kind: 'text', tag: 'p', position: { chapter: 2, block: 0 }, lines: [{ top: 0, bottom: 10 }], numbered: true, direction: 'ltr' },
      ],
    })
    const secondPage = defined(plan.pages[1], 'The fixture has no second page.')
    plan.pages.push({
      ...secondPage,
      flow: 'two',
      windows: [
        { flow: 'one', start: 170, end: 180, top: 0, column: 0, columns: 1 },
        { flow: 'two', start: 0, end: 10, top: 10, column: 0, columns: 1 },
      ],
    })
    expect(
      numberLines(measurements, plan, { interval: 1, start: 3, restart: 'never', area: 'text', side: 'start', system: 'arabic' }).map(
        (page) => page.lines.map((line) => line.value),
      ),
    ).toEqual([
      [3, 4, 5, 6, 7, 8, 9],
      [10, 11, 12, 13, 14, 15, 16, 17],
      [18, 19],
    ])
  })

  test('restarts a section counter when the chapter changes within one flow', () => {
    const { measurements, plan } = fixtures()
    const flow = flowingAt(measurements, 0)
    flow.blocks.push({
      kind: 'text',
      tag: 'p',
      position: { chapter: 1, block: 0 },
      lines: [{ top: 160, bottom: 170 }],
      numbered: true,
      direction: 'ltr',
    })
    plan.pages = [
      {
        ...defined(plan.pages[0], 'The fixture has no first page.'),
        windows: [{ flow: 'one', start: 0, end: 180, top: 0, column: 0, columns: 1 }],
      },
    ]

    const lines = numberLines(measurements, plan, {
      interval: 1,
      start: 3,
      restart: 'section',
      area: 'text',
      side: 'outer',
      system: 'arabic',
    })[0]?.lines
    expect(lines?.at(-1)?.value).toBe(3)
  })

  test('skips uncounted lines measured inside a numbered container', () => {
    const { measurements, plan } = fixtures()
    const flow = flowingAt(measurements, 0)
    const text = defined(flow.blocks[1], 'The fixture has no text block.')
    const headingLine = defined(text.lines[0], 'The fixture text block has no first line.')
    text.lines[0] = { ...headingLine, counted: false }
    const lines = numberLines(measurements, plan, {
      interval: 1,
      start: 1,
      restart: 'section',
      area: 'text',
      side: 'outer',
      system: 'arabic',
    })
    expect(lines[0]?.lines[0]).toMatchObject({ value: 1, top: 20 })
  })

  test('pins interval cadence to multiples independently of start', () => {
    const { measurements, plan } = fixtures()
    const first = numberLines(measurements, plan, {
      interval: 5,
      start: 3,
      restart: 'section',
      area: 'text',
      side: 'outer',
      system: 'arabic',
    })[0]?.lines[0]
    expect(first).toMatchObject({ value: 5, top: 30 })
  })

  test('names the line-number setting and clearance when its numbering system runs out', () => {
    const { measurements, plan } = fixtures()
    expect(() =>
      numberLines(measurements, plan, { interval: 1, start: 4000, restart: 'never', area: 'text', side: 'outer', system: 'roman-lower' }),
    ).toThrow(
      'settings.lineNumbers value 4000 exceeds the roman-lower numbering system maximum of 3999; ' +
        'use arabic numbering or restart line numbers by section or page to clear this refusal',
    )
  })
})

describe('lineKeyedLabels', () => {
  test.each([
    ['never', 8],
    ['section', 8],
    ['page', 1],
  ] as const)('uses $0 restart policy, repeats shared lines and keys a wrapping lemma to its start', (restart, expected) => {
    const { measurements, plan } = fixtures()
    const flow = flowingAt(measurements, 0)
    flow.lineNoteAnchors = [
      { id: 'first', top: 80, block: 1 },
      { id: 'second', top: 80, block: 1 },
    ]
    expect(lineKeyedLabels(measurements, plan, { interval: 5, start: 1, restart, area: 'text', side: 'outer', system: 'arabic' })).toEqual([
      { id: 'first', value: expected },
      { id: 'second', value: expected },
    ])
  })

  test.each([
    ['never', [7, 8]],
    ['page', [7, 1]],
  ] as const)('labels a split block on its first page and continuation under $0 restarts', (restart, expected) => {
    const { measurements, plan } = fixtures()
    const flow = flowingAt(measurements, 0)
    flow.lineNoteAnchors = [
      { id: 'first-page', top: 70, block: 1 },
      { id: 'continuation', top: 80, block: 1 },
    ]
    expect(lineKeyedLabels(measurements, plan, { interval: 1, start: 1, restart, area: 'text', side: 'outer', system: 'arabic' })).toEqual([
      { id: 'first-page', value: expected[0] },
      { id: 'continuation', value: expected[1] },
    ])
  })

  test('keys a lemma whose start falls inside a line to that containing line', () => {
    const { measurements, plan } = fixtures()
    const flow = flowingAt(measurements, 0)
    flow.lineNoteAnchors = [{ id: 'spanning', top: 85, block: 1 }]
    expect(
      lineKeyedLabels(measurements, plan, { interval: 1, start: 1, restart: 'never', area: 'text', side: 'outer', system: 'arabic' }),
    ).toEqual([{ id: 'spanning', value: 8 }])
  })

  test('refuses an anchor on an uncounted line', () => {
    const { measurements, plan } = fixtures()
    const flow = flowingAt(measurements, 0)
    const block = defined(flow.blocks[1], 'The fixture has no text block.')
    block.lines[0] = { top: 10, bottom: 20, counted: false }
    flow.lineNoteAnchors = [{ id: 'held', top: 10, block: 1 }]
    expect(
      lineKeyedLabels(measurements, plan, { interval: 1, start: 1, restart: 'never', area: 'text', side: 'outer', system: 'arabic' })[0],
    ).toMatchObject({
      id: 'held',
      refusal:
        'line-keyed note held starts on a line that line numbering does not count; ' +
        'move its lemma to a counted text line or remove line keying to clear this refusal',
    })
  })
})

test('resolves physical and directional sides', () => {
  expect(resolveMarginSide('outer', { side: 'left' }, 'ltr')).toBe('left')
  expect(resolveMarginSide('inner', { side: 'left' }, 'ltr')).toBe('right')
  expect(resolveMarginSide('start', { side: 'left' }, 'rtl')).toBe('right')
  expect(resolveMarginSide('end', { side: 'right' }, 'rtl')).toBe('left')
})

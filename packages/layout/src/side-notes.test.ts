import { expect, test } from 'bun:test'
import type { Plan } from '@segnavia/format'
import { evaluateScript } from './evaluate-script.test-helper.ts'
import { flow, input } from './paginate-book.test-helper.ts'
import { placeSideNotes, placeSideNotesScript, stackDownward } from './side-notes.ts'

test('places side notes on the page containing their anchor', async () => {
  const measurements = input({
    flows: [
      {
        ...flow('flow', 'chapter', []),
        sideNotes: [
          { id: 'start', kind: 'block', top: 30, direction: 'ltr' },
          { id: 'end', kind: 'inline', top: 40, direction: 'ltr' },
          { id: 'second', kind: 'inline', top: 80, direction: 'rtl' },
        ],
      },
    ],
  })
  const page = (start: number, end: number, side: 'left' | 'right'): Plan['pages'][number] => ({
    kind: 'body',
    number: 1,
    sequence: 'body',
    flow: 'flow',
    role: 'body',
    side,
    windows: [{ flow: 'flow', start, end, top: 5, column: 0, columns: 1 }],
    notes: [],
    blank: false,
    sectionOpening: false,
    variables: {},
    parent: 'body',
    face: 'recto',
    fingerprint: '',
  })
  const plan: Plan = {
    version: 10,
    fingerprint: '',
    breaks: [],
    pages: [page(0, 60, 'right'), page(60, 100, 'left')],
    folios: ['1', '2'],
    folioPrints: [true, true],
    numberingTotals: ['2', '2'],
    total: '2',
    documentFolios: ['1', '2'],
    documentTotal: '2',
    recordTotals: {},
    records: {},
  }
  const placed = placeSideNotes(measurements, plan, { area: 'margin', side: 'start' })
  expect(placed[0]?.notes.map((note) => note.id)).toEqual(['start', 'end'])
  expect(placed[1]).toEqual({ page: 1, notes: [{ id: 'second', top: 25, column: 0, columns: 1, side: 'right' }] })
  const embedded = await evaluateScript(placeSideNotesScript(), { placeSideNotes, stackDownward })
  expect(embedded.placeSideNotes(measurements, plan, { area: 'margin', side: 'start' })).toEqual(placed)
  expect(embedded.stackDownward([{ top: 10, height: 5 }], 2)).toEqual(stackDownward([{ top: 10, height: 5 }], 2))
})

test('stacks overlapping side notes downward with a gap', () => {
  expect(
    stackDownward(
      [
        { top: 10, height: 20 },
        { top: 15, height: 10 },
        { top: 50, height: 5 },
      ],
      4,
    ),
  ).toEqual([10, 34, 50])
})

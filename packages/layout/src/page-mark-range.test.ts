import { expect, test } from 'bun:test'
import { pageMarkRange } from './page-mark-range.ts'

const line = (index: number) => ({ top: index * 10, bottom: index * 10 + 10 })
const window = (flow: string, start: number, end: number) => ({ flow, start, end, top: 0, column: 0, columns: 1 })

test('reports the deepest marked elements at a page edge in document order', () => {
  const flows: Parameters<typeof pageMarkRange>[0] = [
    {
      id: 'passage',
      kind: 'chapter',
      blocks: [
        {
          kind: 'text',
          tag: 'p',
          position: { chapter: 1, block: 1 },
          id: 'article',
          lines: [line(0), line(1)],
          lineEdgeOwners: [
            { first: 'letter-1', last: 'word-2' },
            { first: 'word-3', last: 'word-3' },
          ],
        },
      ],
    },
  ]
  expect(pageMarkRange(flows, { windows: [window('passage', 0, 10)] })).toEqual({
    first: 'letter-1',
    last: 'word-2',
  })
  expect(pageMarkRange(flows, { windows: [window('passage', 10, 20)] })).toEqual({
    first: 'word-3',
    last: 'word-3',
  })
})

test('reports eight words per line across a boundary in logical order', () => {
  const lineEdgeOwners = Array.from({ length: 14 }, (_, index) => ({
    first: `word-${String(index * 8 + 1)}`,
    last: `word-${String(index * 8 + 8)}`,
  }))
  const flows: Parameters<typeof pageMarkRange>[0] = [
    {
      id: 'passage',
      kind: 'chapter',
      blocks: [
        {
          kind: 'text',
          tag: 'p',
          position: { chapter: 1, block: 1 },
          lines: Array.from({ length: 14 }, (_, index) => line(index)),
          lineEdgeOwners,
        },
      ],
    },
  ]
  const pages = [{ windows: [window('passage', 0, 70)] }, { windows: [window('passage', 70, 140)] }]
  const ranges = pages.map((page) => pageMarkRange(flows, page))
  expect(ranges).toEqual([
    { first: 'word-1', last: 'word-56' },
    { first: 'word-57', last: 'word-112' },
  ])
})

test('reports a nested mark when the page ends inside it', () => {
  const flows: Parameters<typeof pageMarkRange>[0] = [
    {
      id: 'passage',
      kind: 'chapter',
      blocks: [
        {
          kind: 'text',
          tag: 'p',
          position: { chapter: 1, block: 1 },
          lines: [line(0)],
          lineEdgeOwners: [{ first: 'word-1', last: 'letter-2' }],
        },
      ],
    },
  ]
  expect(pageMarkRange(flows, { windows: [window('passage', 0, 10)] })).toEqual({
    first: 'word-1',
    last: 'letter-2',
  })
})

test('preserves block ids when measurements have no inline marks', () => {
  const flows: Parameters<typeof pageMarkRange>[0] = [
    {
      id: 'body',
      kind: 'chapter',
      blocks: [{ kind: 'text', tag: 'p', position: { chapter: 1, block: 1 }, id: 'paragraph', lines: [line(0)] }],
    },
  ]
  expect(pageMarkRange(flows, { windows: [window('body', 0, 10)] })).toEqual({
    first: 'paragraph',
    last: 'paragraph',
  })
})

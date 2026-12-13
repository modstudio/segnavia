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
          marks: [
            { id: 'article', first: 0, last: 1, depth: 0 },
            { id: 'word-1', first: 0, last: 0, depth: 1 },
            { id: 'letter-1', first: 0, last: 0, depth: 2 },
            { id: 'word-2', first: 0, last: 0, depth: 1 },
            { id: 'word-3', first: 1, last: 1, depth: 1 },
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

test('covers several words per line once across page boundaries in logical order', () => {
  const marks = Array.from({ length: 112 }, (_, index) => ({
    id: `word-${String(index + 1)}`,
    first: Math.floor(index / 8),
    last: Math.floor(index / 8),
    depth: 1,
  }))
  const flows: Parameters<typeof pageMarkRange>[0] = [
    {
      id: 'hebrew',
      kind: 'chapter',
      blocks: [
        {
          kind: 'text',
          tag: 'p',
          position: { chapter: 1, block: 1 },
          lines: Array.from({ length: 14 }, (_, index) => line(index)),
          marks,
        },
      ],
    },
  ]
  const pages = [{ windows: [window('hebrew', 0, 70)] }, { windows: [window('hebrew', 70, 140)] }]
  const ranges = pages.map((page) => pageMarkRange(flows, page))
  expect(ranges).toEqual([
    { first: 'word-1', last: 'word-56' },
    { first: 'word-57', last: 'word-112' },
  ])
  const covered = ranges.flatMap((range) => {
    const first = Number(range.first?.slice('word-'.length))
    const last = Number(range.last?.slice('word-'.length))
    return Array.from({ length: last - first + 1 }, (_, index) => first + index)
  })
  expect(covered).toEqual(Array.from({ length: 112 }, (_, index) => index + 1))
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
          marks: [
            { id: 'word-1', first: 0, last: 0, depth: 1 },
            { id: 'word-2', first: 0, last: 0, depth: 1 },
            { id: 'letter-2', first: 0, last: 0, depth: 2 },
          ],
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

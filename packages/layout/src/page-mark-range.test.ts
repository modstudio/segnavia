import { expect, test } from 'bun:test'
import { pageMarkRange } from './page-mark-range.ts'

const line = (index: number) => ({ top: index * 10, bottom: index * 10 + 10 })

test('reports the deepest marked elements at a page edge in document order', () => {
  const flows = [
    {
      id: 'passage',
      kind: 'chapter',
      blocks: [
        {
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
  expect(pageMarkRange(flows as never, { windows: [{ flow: 'passage', start: 0, end: 10 }] } as never)).toEqual({
    first: 'letter-1',
    last: 'letter-1',
  })
  expect(pageMarkRange(flows as never, { windows: [{ flow: 'passage', start: 10, end: 20 }] } as never)).toEqual({
    first: 'word-3',
    last: 'word-3',
  })
})

test('covers a 112-word Hebrew passage once in logical order', () => {
  const marks = Array.from({ length: 112 }, (_, index) => ({ id: `word-${String(index + 1)}`, first: index, last: index, depth: 1 }))
  const flows = [{ id: 'hebrew', kind: 'chapter', blocks: [{ lines: marks.map((_, index) => line(index)), marks }] }]
  const pages = [
    { windows: [{ flow: 'hebrew', start: 0, end: 560 }] },
    { windows: [{ flow: 'hebrew', start: 560, end: 1_120 }] },
  ]
  const ranges = pages.map((page) => pageMarkRange(flows as never, page as never))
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

test('preserves block ids when measurements have no inline marks', () => {
  const flows = [{ id: 'body', kind: 'chapter', blocks: [{ id: 'paragraph', lines: [line(0)] }] }]
  expect(pageMarkRange(flows as never, { windows: [{ flow: 'body', start: 0, end: 10 }] } as never)).toEqual({
    first: 'paragraph',
    last: 'paragraph',
  })
})

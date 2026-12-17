import { expect, test } from 'bun:test'
import { block, flow, input, win } from './paginate-book.test-helper.ts'
import { paginateBook } from './paginate-book.ts'

test('a three-column run is balanced on one page', () => {
  const pages = paginateBook(input({ flows: [flow('c1', 'chapter', [block('text', 'p', 1, 1, 6, 0, { columns: 3 })])] })).pages
  expect(pages).toHaveLength(1)
  expect(pages[0]?.windows).toEqual([win('c1', 0, 20, 0, 0, 3), win('c1', 20, 40, 0, 1, 3), win('c1', 40, 60, 0, 2, 3)])
})

test('column runs lay out inside a block without merging adjacent run identities', () => {
  const nested = block('text', 'p', 1, 1, 5, 0, {
    columnRuns: [
      { start: 1, end: 3, columns: 2 },
      { start: 3, end: 4, columns: 2 },
    ],
  })
  const windows = paginateBook(input({ geometry: { textHeight: 200, notesGap: 10 }, flows: [flow('c1', 'chapter', [nested])] })).pages[0]
    ?.windows
  expect(windows).toEqual([
    win('c1', 0, 10, 0),
    win('c1', 10, 20, 10, 0, 2),
    win('c1', 20, 30, 10, 1, 2),
    win('c1', 30, 40, 20, 0, 2),
    win('c1', 40, 50, 30),
  ])
})

test('nested column run identity includes its owning block', () => {
  const sharedRun = { start: 0, end: 1, columns: 2 }
  const blocks = [block('text', 'p', 1, 1, 1, 0, { columnRuns: [sharedRun] }), block('text', 'p', 1, 2, 1, 10, { columnRuns: [sharedRun] })]
  const windows = paginateBook(input({ flows: [flow('c1', 'chapter', blocks)] })).pages[0]?.windows
  expect(windows).toEqual([win('c1', 0, 10, 0, 0, 2), win('c1', 10, 20, 10, 0, 2)])
})

test('a keep run that fits stays within one column', () => {
  const kept = block('text', 'p', 1, 1, 4, 0, { columns: 2, keepRuns: [{ start: 1, end: 3 }] })
  const pages = paginateBook(input({ geometry: { textHeight: 40, notesGap: 10 }, flows: [flow('c1', 'chapter', [kept])] })).pages
  expect(pages).toHaveLength(1)
  expect(pages[0]?.windows).toEqual([win('c1', 0, 30, 0, 0, 2), win('c1', 30, 40, 0, 1, 2)])
})

test('a keep run taller than the page splits across columns', () => {
  const kept = block('text', 'p', 1, 1, 4, 0, { columns: 2, keepRuns: [{ start: 0, end: 4 }] })
  const pages = paginateBook(input({ geometry: { textHeight: 30, notesGap: 10 }, flows: [flow('c1', 'chapter', [kept])] })).pages
  expect(pages).toHaveLength(1)
  expect(pages[0]?.windows).toEqual([win('c1', 0, 20, 0, 0, 2), win('c1', 20, 40, 0, 1, 2)])
})

test('a block with malformed column runs is refused by name', () => {
  const malformed = block('text', 'p', 1, 1, 2, 0)
  malformed.columnRuns = [{ start: 0, end: 3, columns: 2 }]
  const result = paginateBook(input({ flows: [flow('c1', 'chapter', [malformed])] }))
  expect(result.refusals).toEqual([
    {
      tag: 'p',
      position: { chapter: 1, block: 1 },
      message:
        'The p at chapter 1 block 1 could not establish its column runs; ' +
        'use ordered, non-overlapping line ranges within the block and integer column counts from 1 to 12 to clear this refusal.',
    },
  ])
})

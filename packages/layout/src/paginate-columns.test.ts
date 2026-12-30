import { expect, test } from 'bun:test'
import { block, flow, input, note, win } from './paginate-book.test-helper.ts'
import { paginateBook } from './paginate-book.ts'

test('header repeat follows the first placed line rather than its block', () => {
  const measuredHeader = block('text', 'div', 1, 1, 6, 0)
  measuredHeader.lines[5] = { top: 50, bottom: 60, headerHeight: 10 }
  const pages = paginateBook(input({ flows: [flow('c1', 'chapter', [measuredHeader])] })).pages
  expect(pages.map((page) => ({ window: page.windows[0], header: page.headerRepeat }))).toEqual([
    { window: win('c1', 0, 50, 0), header: undefined },
    { window: win('c1', 50, 60, 10), header: 10 },
  ])
})

test('flow edges include decoration that opens and closes on their lines', () => {
  const decorated = block('text', 'div', 1, 1, 2, 20)
  decorated.lines[0] = { top: 20, bottom: 30, decorationTop: 4 }
  decorated.lines[1] = { top: 30, bottom: 40, decorationBottom: 52 }
  const pages = paginateBook(input({ flows: [flow('c1', 'chapter', [decorated])] })).pages
  expect(pages.map((page) => page.windows)).toEqual([[win('c1', 0, 30, 0)], [win('c1', 30, 52, 0)]])
})

test("the space before a section's first line starts the window at the flow top", () => {
  const pages = paginateBook(
    input({ geometry: { textHeight: 600, notesGap: 10 }, flows: [flow('c1', 'chapter', [block('text', 'p', 1, 1, 1, 500)])] }),
  ).pages
  expect(pages[0]?.windows).toEqual([win('c1', 0, 510, 0)])
})

test("the space before a section's first line is capped to leave room for it", () => {
  const result = paginateBook(input({ flows: [flow('c1', 'chapter', [block('text', 'p', 1, 1, 1, 500)])] }))
  expect(result.refusals).toEqual([])
  expect(result.pages[0]?.windows).toEqual([win('c1', 460, 510, 0)])
})

test("the space before a section's first line yields to it and its note", () => {
  const result = paginateBook(
    input({
      geometry: { textHeight: 100, notesGap: 10 },
      flows: [flow('c1', 'chapter', [block('text', 'p', 1, 1, 1, 85, { footnoteRefs: [{ note: 'n1', line: 0 }] })])],
      notes: [note('n1', 3)],
    }),
  )
  expect(result.refusals).toEqual([])
  expect(result.pages).toHaveLength(1)
  expect(result.pages[0]?.notes).toEqual([{ id: 'n1', series: 'footnote', whole: true, start: 0, end: 3 }])
  expect(result.pages[0]?.windows).toEqual([win('c1', 35, 95, 0)])
})

test("each column in the opening run places its first line after the section's space before", () => {
  const columns = block('text', 'p', 1, 1, 4, 20, { columns: 2 })
  const windows = paginateBook(input({ flows: [flow('c1', 'chapter', [columns])] })).pages[0]?.windows
  expect(windows).toEqual([win('c1', 0, 40, 0, 0, 2), win('c1', 40, 60, 20, 1, 2)])
})

test('an edge between decorated blocks is the midpoint of their decoration extents', () => {
  const first = block('text', 'div', 1, 1, 1, 0)
  const second = block('text', 'div', 1, 2, 1, 30, { breakBefore: true })
  first.lines[0] = { top: 0, bottom: 10, decorationBottom: 24 }
  second.lines[0] = { top: 30, bottom: 40 }
  const pages = paginateBook(input({ flows: [flow('c1', 'chapter', [first, second])] })).pages
  expect(pages.map((page) => page.windows)).toEqual([[win('c1', 0, 27, 0)], [win('c1', 27, 40, -3)]])
})

test('an overlapping opening edge is not clipped by a preceding closing reach', () => {
  const first = block('text', 'div', 1, 1, 1, 0)
  const second = block('text', 'div', 1, 2, 1, 28, { breakBefore: true })
  first.lines[0] = { top: 0, bottom: 10, decorationBottom: 24 }
  second.lines[0] = { top: 28, bottom: 38, decorationTop: 20 }
  const pages = paginateBook(input({ flows: [flow('c1', 'chapter', [first, second])] })).pages
  expect(pages.map((page) => page.windows)).toEqual([[win('c1', 0, 20, 0)], [win('c1', 20, 38, 0)]])
})

test('a trailing reach cannot move an internal edge past the next line', () => {
  const first = block('text', 'div', 1, 1, 1, 0)
  const second = block('text', 'div', 1, 2, 1, 30, { id: 'next', breakBefore: true })
  first.lines[0] = { top: 0, bottom: 10, decorationBottom: 50 }
  const pages = paginateBook(input({ flows: [flow('c1', 'chapter', [first, second])] })).pages
  expect(pages.map((page) => page.windows)).toEqual([[win('c1', 0, 30, 0)], [win('c1', 30, 40, 0)]])
})

test('an edge inside a decorated box remains the line midpoint', () => {
  const decorated = block('text', 'div', 1, 1, 2, 0)
  decorated.lines[0] = { top: 0, bottom: 10, decorationTop: -8 }
  decorated.lines[1] = { top: 10, bottom: 20, decorationBottom: 28 }
  const pages = paginateBook(input({ geometry: { textHeight: 18, notesGap: 10 }, flows: [flow('c1', 'chapter', [decorated])] })).pages
  expect(pages.map((page) => page.windows)).toEqual([[win('c1', -8, 10, 0)], [win('c1', 10, 28, 0)]])
})

test('closing decoration moves a last line that no longer fits to the next page', () => {
  const decorated = block('text', 'div', 1, 1, 2, 0)
  decorated.lines[1] = { top: 40, bottom: 50, decorationBottom: 58 }
  const pages = paginateBook(input({ flows: [flow('c1', 'chapter', [decorated])] })).pages
  expect(pages.map((page) => page.windows)).toEqual([[win('c1', 0, 25, 0)], [win('c1', 25, 58, -15)]])
})

test('ruled columns share the opening and closing space only on the fragments that carry it', () => {
  const directionSet = block('text', 'div', 1, 1, 8, 12, {
    columns: 2,
    sharedColumnStart: 12,
    sharedColumnEnd: 12,
  })
  directionSet.lines[0] = { top: 12, bottom: 22, decorationTop: 0 }
  directionSet.lines[7] = { top: 82, bottom: 92, decorationBottom: 104 }
  const pages = (textHeight: number) =>
    paginateBook(input({ geometry: { textHeight, notesGap: 10 }, flows: [flow('c1', 'chapter', [directionSet])] })).pages
  expect(pages(64).map((page) => page.windows)).toEqual([[win('c1', 0, 52, 0, 0, 2), win('c1', 52, 104, 12, 1, 2)]])
  expect(pages(32).map((page) => page.windows)).toEqual([
    [win('c1', 0, 32, 0, 0, 2), win('c1', 32, 52, 12, 1, 2)],
    [win('c1', 52, 72, 0, 0, 2), win('c1', 72, 104, 0, 1, 2)],
  ])
})

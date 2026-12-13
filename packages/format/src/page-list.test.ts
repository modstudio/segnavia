import { expect, test } from 'bun:test'
import { PAGE_LIST_VERSION, PageList, pageListFromFacts } from './page-list.ts'
import { PREFLIGHT_BLOCK_LIMIT, PREFLIGHT_PAGES_LIMIT } from './preflight-report-bounds.ts'

test('a page list survives a JSON round trip', () => {
  const list = pageListFromFacts({
    pages: [
      { folio: 'א', first: 'word-1', last: 'word-56' },
      { folio: 'ב', first: 'word-57', last: 'word-112' },
    ],
  })
  expect(PageList.parse(JSON.parse(JSON.stringify(list)))).toEqual({
    version: PAGE_LIST_VERSION,
    pages: [
      { first: 'word-1', last: 'word-56' },
      { first: 'word-57', last: 'word-112' },
    ],
  })
})

test('a page list keeps the preflight page and id bounds', () => {
  const id = 'א'.repeat(PREFLIGHT_BLOCK_LIMIT)
  expect(
    PageList.parse({ version: 1, pages: Array.from({ length: PREFLIGHT_PAGES_LIMIT }, () => ({ first: id, last: id })) }).pages,
  ).toHaveLength(PREFLIGHT_PAGES_LIMIT)
  expect(() => PageList.parse({ version: 1, pages: [{ first: `${id}א`, last: id }] })).toThrow()
  expect(() =>
    PageList.parse({ version: 1, pages: Array.from({ length: PREFLIGHT_PAGES_LIMIT + 1 }, () => ({ first: id, last: id })) }),
  ).toThrow()
})

test('building a page list refuses the first page without a marked range', () => {
  expect(() => pageListFromFacts({ pages: [{ folio: 'א', first: 'word-1', last: 'word-20' }, { folio: 'ב' }] })).toThrow(
    'Page 2 has no marked range',
  )
})

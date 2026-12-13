import { expect, test } from 'bun:test'
import type { DocumentInput } from '@segnavia/format'
import { parsePagesPdfPageLists } from './pages-pdf-page-list.ts'

const page: DocumentInput = { type: 'document', kind: 'page', children: [], id: 'first' }
const second: DocumentInput = { ...page, id: 'second' }
const pageList = { version: 1 as const, pages: [{ first: 'word-1', last: 'word-2' }] }

test('parses each pagesPdf input page list independently and preserves direct inputs', () => {
  expect(parsePagesPdfPageLists([{ page, pageList }, second])).toEqual([
    { page, pageList, id: 'first' },
    { page: second, id: 'second' },
  ])
})

import { expect } from 'bun:test'
import type { BookItem } from './book-section.ts'
import { expectDefined } from './expect-defined.test-helper.ts'

type FlowingBookItem = Extract<BookItem, { html: string }>

export function expectFlowingBookItem(item: BookItem | undefined): asserts item is FlowingBookItem {
  expectDefined(item)
  expect('html' in item).toBe(true)
  if (!('html' in item)) throw new Error('the book fixture needs a flowing section')
}

export const bookItemNumbering = (item: BookItem): unknown => ('numbering' in item ? item.numbering : undefined)

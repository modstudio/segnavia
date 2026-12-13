import { expect, test } from 'bun:test'
import { embeddedComposerMarkFunctionValues } from './composer-marks.ts'
import {
  clearPageListCarrier,
  embeddedComposerPageListFunctionValues,
  outOfOrderPage,
  PAGE_LIST_BREAK_ATTRIBUTE,
  PAGE_LIST_START_ATTRIBUTE,
  pageListIdRefusal,
  pageListOrderRefusal,
  pageListPairInOrder,
} from './composer-page-list.ts'

const list = { version: 1 as const, pages: [{ first: 'shared', last: 'shared' }] }

test('refuses an ambiguous page edge id and names what clears it', () => {
  expect(pageListIdRefusal(list, new Map([['shared', 2]]))).toContain(
    'Page 1 names "shared", which marks more than one element. Give every marked element a unique data-segnavia-id',
  )
})

test('refuses a removed page edge id by its saved page', () => {
  expect(pageListIdRefusal(list, new Map())).toContain('Page 1 names "shared", which the document no longer marks')
})

test('nested marks are in logical content order in either element direction', () => {
  expect(pageListPairInOrder(2, true)).toBe(true)
  expect(pageListPairInOrder(4, true)).toBe(true)
  expect(pageListPairInOrder(2, false)).toBe(false)
})

test('an out-of-order saved range refuses and names its page', () => {
  const page = outOfOrderPage([true, false])
  expect(pageListOrderRefusal(page)).toContain('Page 2 has marks out of document order')
})

test('clears page-list carriers from author markup before applying a list', () => {
  const startAttributes = new Set([PAGE_LIST_START_ATTRIBUTE])
  const authoredStart = {
    tagName: 'SPAN',
    hasAttribute: (name: string) => startAttributes.has(name),
    removeAttribute: (name: string) => startAttributes.delete(name),
    remove: () => {},
  }
  let breakRemoved = false
  const authoredBreak = {
    tagName: 'BR',
    hasAttribute: (name: string) => name === PAGE_LIST_BREAK_ATTRIBUTE,
    removeAttribute: () => {},
    remove: () => {
      breakRemoved = true
    },
  }
  clearPageListCarrier(authoredStart, PAGE_LIST_START_ATTRIBUTE, PAGE_LIST_BREAK_ATTRIBUTE)
  clearPageListCarrier(authoredBreak, PAGE_LIST_START_ATTRIBUTE, PAGE_LIST_BREAK_ATTRIBUTE)
  expect(startAttributes.size).toBe(0)
  expect(breakRemoved).toBe(true)
})

test('embedded composer functions do not close over attribute constants', () => {
  const forbidden = ['PAGE_LIST_START_ATTRIBUTE', 'PAGE_LIST_BREAK_ATTRIBUTE', 'COMPOSITION_CONTINUATION_ATTRIBUTE']
  const functions = [...embeddedComposerPageListFunctionValues, ...embeddedComposerMarkFunctionValues]
  for (const [name, fn] of functions) {
    for (const constant of forbidden) expect(`${name}:${fn.toString()}`).not.toContain(constant)
  }
})

import { expect, test } from 'bun:test'
import { hiddenAuthorColumnChildren } from './composer-column-pruning.ts'

test('author column clones hide only children wholly outside their window', () => {
  const children = [
    { top: 0, bottom: 20 },
    { top: 20, bottom: 40 },
    { top: 40, bottom: 60 },
    { top: 60, bottom: 80 },
  ]
  expect(hiddenAuthorColumnChildren(children, { start: 25, end: 65 })).toEqual([0])
  expect(hiddenAuthorColumnChildren(children, { start: 20, end: 40 })).toEqual([0, 2, 3])
})

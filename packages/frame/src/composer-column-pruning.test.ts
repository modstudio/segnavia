import { expect, test } from 'bun:test'
import { removableAuthorColumnChildren } from './composer-column-pruning.ts'

test('author column clones remove only children wholly after their window', () => {
  const children = [
    { top: 0, bottom: 20 },
    { top: 20, bottom: 40 },
    { top: 40, bottom: 60 },
    { top: 60, bottom: 80 },
  ]
  expect(removableAuthorColumnChildren(children, { start: 25, end: 65 })).toEqual([])
  expect(removableAuthorColumnChildren(children, { start: 20, end: 40 })).toEqual([2, 3])
})

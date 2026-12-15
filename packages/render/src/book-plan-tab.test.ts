import { expect, test } from 'bun:test'
import { parseBookPlanTargets } from './book-plan-tab.ts'

test('maps composed target ids to their whole-plan pages and folios', () => {
  expect(parseBookPlanTargets('{"later-heading":{"page":12,"folio":"יב"}}')).toEqual({
    'later-heading': { page: 12, folio: 'יב' },
  })
})

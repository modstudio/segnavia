import { expect, test } from 'bun:test'
import { composedBookTargets } from './book-plan-tab.ts'

test('maps composed target ids to their whole-plan pages and folios', () => {
  const attributes = new Map([
    ['data-segnavia-book-page', '12'],
    ['data-segnavia-folio', 'יב'],
  ])
  const page = {
    getAttribute: (name: string) => attributes.get(name) ?? null,
  }
  const target = { id: 'later-heading', closest: () => page }
  const duplicate = { id: 'later-heading', closest: () => page }
  const root = { querySelectorAll: () => [target, duplicate] }

  expect(composedBookTargets(root)).toEqual({ 'later-heading': { page: 12, folio: 'יב' } })
})

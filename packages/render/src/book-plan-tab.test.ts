import { expect, test } from 'bun:test'
import { composedBookTargets } from './book-plan-tab.ts'

test('maps composed target ids to their whole-plan pages and folios', () => {
  const page = {
    getAttribute: (name: string) => (name === 'data-segnavia-book-page' ? '12' : name === 'data-segnavia-folio' ? 'יב' : null),
  }
  const target = { id: 'later-heading', closest: () => page }
  const duplicate = { id: 'later-heading', closest: () => page }
  const root = { querySelectorAll: () => [target, duplicate] } as unknown as ParentNode

  expect(composedBookTargets(root)).toEqual({ 'later-heading': { page: 12, folio: 'יב' } })
})

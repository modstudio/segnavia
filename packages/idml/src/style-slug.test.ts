import { expect, test } from 'bun:test'
import { STYLE_NAME } from '@segnavia/format'
import { styleSlug, styleSlugs } from './style-slug.ts'

test('slugs a group path into a style name', () => {
  expect(styleSlug('Haggadah Text:Piyut:Piyut / 16 / Center 1')).toBe('haggadah-text-piyut-piyut-16-center-1')
  expect(['16 pt', 'כותרת', '--'].map(styleSlug)).toEqual(['s-16-pt', 's-', 's-'])
  for (const name of ['16 pt', 'כותרת', 'A']) expect(styleSlug(name)).toMatch(STYLE_NAME)
})

test('numbers later collisions without reusing a name already taken', () => {
  const styles = ['Group:Name / 12', 'Group:Name 12', 'Group Name 12 2', 'Group-Name-12'].map((name, index) => ({
    id: String(index),
    name,
  }))
  expect([...styleSlugs(styles).values()]).toEqual(['group-name-12', 'group-name-12-2', 'group-name-12-2-2', 'group-name-12-3'])
})

import { expect, test } from 'bun:test'
import { sectionLabel } from './text-run.ts'

test('a section with a blank title is named by its id', () => {
  expect(sectionLabel(' ', 'a')).toBe('a')
  expect(sectionLabel(undefined, 'a')).toBe('a')
  expect(sectionLabel([{ text: 'One' }], 'a')).toBe('One')
})

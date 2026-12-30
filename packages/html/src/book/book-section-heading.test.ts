import { expect, test } from 'bun:test'
import { sectionHeading, sectionLabel } from './book-section-heading.ts'

test('a section lists no entry for a blank label', () => {
  expect(sectionHeading({ title: '' }, 'a', '3')).toEqual([])
  expect(sectionHeading({ title: [{ text: ' ' }] }, 'a')).toEqual([])
  expect(sectionHeading({ title: '', contentsLabel: 'Preface' }, 'a')).toHaveLength(1)
})

test('a message names a section with a blank title by its id', () => {
  expect(sectionLabel(' ', 'a')).toBe('a')
  expect(sectionLabel('One', 'a')).toBe('One')
})

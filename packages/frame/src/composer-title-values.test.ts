import { expect, test } from 'bun:test'
import { bookDocument, parseBookFixture } from '@segnavia/html'
import { embeddedTitleValueFunctions, parsePartValues, partTitleValues, sectionTitleValues } from './composer-title-values.ts'

test('the embedded title value script runs on its own in a fresh scope', () => {
  const embedded = new Function(`${embeddedTitleValueFunctions()}\nreturn sectionTitleValues`)() as typeof sectionTitleValues
  const parts = '{"#gate":"II"}'
  expect(
    embedded(
      [
        { name: 'title', kind: 'text', from: 'section-title', pick: 'first' },
        { name: 'part', kind: 'text', from: 'part-number', part: 'gate', pick: 'first' },
      ],
      [
        {
          getAttribute: (name) => ({ 'data-segnavia-section-title': 'Opening', 'data-segnavia-parts': parts })[name] ?? null,
          getBoundingClientRect: () => ({ top: 0 }),
        },
      ],
      [],
      0,
      () => 0,
    ),
  ).toEqual([
    { name: 'title', value: 'Opening', line: 0, scope: 'flow' },
    { name: 'part', value: 'II', line: 0, scope: 'flow' },
  ])
})

test('resolves a top-level chapter number once from its section attribute', () => {
  const variables = [
    { name: 'chapter', kind: 'text' as const, from: 'chapter-number' as const, pick: 'first' as const },
    { name: 'part', kind: 'text' as const, from: 'part-number' as const, part: 'gate', pick: 'first' as const },
  ]
  const book = parseBookFixture({
    title: 'Book',
    mode: 'continuous',
    numbering: { chapters: {} },
    chapters: [{ title: 'Chapter', html: '<p>Text</p>' }],
  })
  const built = bookDocument(book, { build: 'galley' })
  expect(built.html).toContain('data-segnavia-section-number="1"')
  expect(built.html).not.toContain('#chapter')
  expect(partTitleValues(variables, { '#gate': 'II' })).toEqual([{ name: 'part', value: 'II', line: 0, scope: 'flow' }])
  expect(
    sectionTitleValues(
      variables,
      [{ getAttribute: (name) => (name === 'data-segnavia-section-number' ? '1' : null), getBoundingClientRect: () => ({ top: 0 }) }],
      [],
      0,
      () => 0,
    ),
  ).toEqual([
    { name: 'chapter', value: '1', line: 0, scope: 'flow' },
    { name: 'part', value: '', line: 0, scope: 'flow' },
  ])
})

test('treats malformed and inherited part values as absent', () => {
  expect(parsePartValues('{')).toEqual({})
  expect(
    sectionTitleValues(
      [{ name: 'part', kind: 'text', from: 'part-title', part: 'constructor', pick: 'first' }],
      [{ getAttribute: (name) => (name === 'data-segnavia-parts' ? '{}' : null), getBoundingClientRect: () => ({ top: 0 }) }],
      [],
      0,
      () => 0,
    ),
  ).toEqual([{ name: 'part', value: '', line: 0, scope: 'flow' }])
})

test('leaves chapter-number empty while resolving part-number on a part opening', () => {
  expect(
    sectionTitleValues(
      [
        { name: 'chapter', kind: 'text', from: 'chapter-number', pick: 'first' },
        { name: 'part', kind: 'text', from: 'part-number', part: 'gate', pick: 'first' },
      ],
      [
        {
          getAttribute: (name) => (name === 'data-segnavia-parts' ? '{"#gate":"II"}' : null),
          getBoundingClientRect: () => ({ top: 0 }),
        },
      ],
      [],
      0,
      () => 0,
    ),
  ).toEqual([
    { name: 'chapter', value: '', line: 0, scope: 'flow' },
    { name: 'part', value: 'II', line: 0, scope: 'flow' },
  ])
})

function kavanaAttribute(value: string | null) {
  return (name: string) => (name === 'data-segnavia-kavana' ? value : null)
}

test('kavana clears at the next section boundary', () => {
  const nodes = ['Intention', null].map((value, top) => ({
    getAttribute: kavanaAttribute(value),
    getBoundingClientRect: () => ({ top }),
  }))
  expect(sectionTitleValues([{ name: 'kavana', kind: 'text', from: 'kavana', pick: 'first' }], nodes, [], 0, (top) => top)).toEqual([
    { name: 'kavana', value: 'Intention', line: 0, scope: 'flow' },
    { name: 'kavana', value: '', line: 1, scope: 'flow' },
  ])
})

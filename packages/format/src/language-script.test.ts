import { expect, test } from 'bun:test'
import { Document } from './document.ts'
import { StyleSheet, TextStyle } from './style-sheet.ts'

const he: NonNullable<TextStyle['languages']>[string] = {
  fontFamily: ['Hebrew'],
  sizeAdjust: 92,
  fontWeight: 700,
  fontStyle: 'italic',
  letterSpacing: { value: 1, unit: 'pt' },
  color: '#123',
}

test('Document accepts language settings and requires a font for every entry', () => {
  const parse = (entry: unknown) =>
    Document.parse({
      type: 'document',
      kind: 'page',
      id: 'page',
      children: [{ type: 'page', id: 'body', body: { html: '<p>Body</p>' } }],
      style: { textStyles: { body: { kind: 'paragraph', languages: { he: entry }, surroundingMarks: 'phrase' } } },
    })
  expect(parse(he).style?.textStyles?.['body']?.languages?.['he']).toEqual(he)
  expect(() => parse({ sizeAdjust: 90 })).toThrow(/fontFamily/)
})

test('only paragraph styles can name languages and each script must be distinct', () => {
  const paragraph = { kind: 'paragraph', languages: { he } }
  expect(() => TextStyle.parse({ ...paragraph, kind: 'character' })).toThrow(/paragraph/)
  expect(() => TextStyle.parse({ ...paragraph, languages: { zz: he } })).toThrow(/script/)
  expect(() => TextStyle.parse({ ...paragraph, languages: { he, yi: he } })).toThrow(/Hebr/)
  expect(() =>
    StyleSheet.parse({ textStyles: { base: paragraph, child: { kind: 'paragraph', basedOn: 'base', languages: { yi: he } } } }),
  ).toThrow(/Hebr/)
})

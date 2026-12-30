import { expect, test } from 'bun:test'
import { bookDocument } from './book-document.ts'
import { parseBookFixture } from './book-test-fixture.ts'

test('opener artwork covers an in-flow heading and kavana while the description follows the art', () => {
  const book = parseBookFixture({
    title: 'Book',
    lang: 'en',
    mode: 'continuous',
    frontMatter: [{ kind: 'contents', title: 'Contents' }],
    chapters: [
      {
        title: 'Kadesh',
        dir: 'auto',
        lang: 'he',
        html: '<p>Text</p>',
        opener: { artwork: { src: 'art.png' }, height: '40mm', kavana: 'Intention', description: 'Read aloud' },
      },
      { title: 'Next', html: '<p>More</p>', opener: { artwork: { src: ' ' } } },
    ],
  })
  const result = bookDocument(book)
  expect(result.html).toContain('data-segnavia-kavana="Intention"')
  expect(result.html).toMatch(/<h1 dir="rtl">Kadesh.*<p [^>]*dir="rtl">Intention/)
  expect(result.html).toMatch(/<div style="grid-area:1\/1;[^"]*background:Canvas;[^"]*"><img/)
  expect(result.html).toMatch(/<p [^>]*dir="rtl">Read aloud/)
  expect(result.headings.filter((heading) => heading.text === 'Kadesh')).toHaveLength(1)
  expect(result.html).toMatch(
    /<h1[^>]*>Kadesh<\/h1>.*Intention.*<img src="art.png" alt [^>]*block-size:40mm;object-fit:contain;.*Read aloud.*<p[^>]*>Text<\/p>/,
  )
  expect(result.html).toMatch(/<h1[^>]*>Next<\/h1><p[^>]*>More<\/p>/)
  expect(result.sections[1]?.kavana).toBe('Intention')
  expect(result.sections[2]?.kavana).toBeUndefined()
})

test('opener paragraphs use their own direction in an English book and carry the book’s paragraph styles', () => {
  const book = parseBookFixture({
    title: 'Book',
    lang: 'en',
    dir: 'ltr',
    mode: 'continuous',
    openerStyles: { title: 'heading', kavana: 'intent', description: 'caption' },
    style: {
      textStyles: {
        heading: { kind: 'paragraph' },
        intent: { kind: 'paragraph' },
        caption: { kind: 'paragraph', textAlign: 'center' },
      },
    },
    chapters: [
      {
        title: 'קידוש',
        html: '<p>Text</p>',
        opener: { kavana: 'כוונה', description: 'תיאור' },
      },
      { title: 'Mixed', html: '<p>Text</p>', opener: { kavana: 'כוונה', description: 'Description' } },
    ],
  })
  const { html } = bookDocument(book)
  expect(html).toContain('<h1 dir="ltr" class="segnavia-style-heading">קידוש</h1>')
  expect(html).toContain('<p class="segnavia-kavana segnavia-style-intent" dir="rtl">כוונה</p>')
  expect(html).toContain('<p class="segnavia-opener-description segnavia-style-caption" dir="rtl">תיאור</p>')
  expect(html).toContain('<p class="segnavia-opener-description segnavia-style-caption" dir="ltr">Description</p>')
})

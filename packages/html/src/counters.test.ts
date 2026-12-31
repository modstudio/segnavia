import { expect, test } from 'bun:test'
import { bookFromDocument, pageOrPrintedFromDocument } from '@segnavia/format'
import { bookDocument } from './book/book-document.ts'
import { bookView } from './book/book-view.ts'
import { parseDocument } from './document.ts'
import { resolveCounters, resolveEdition } from './resolve-edition.ts'

const counters = {
  item: { format: 'alpha-upper', style: 'label' },
  verse: { format: 'hebrew', restart: 'section' },
} as const
const style = { textStyles: { label: { kind: 'character' as const } } }
const marker = '<span data-counter="item"></span>'
const verse = '<span data-counter="verse"></span>'
const reference = '<a data-ref="number" href="#target"></a>'
const section = (html: string) => ({ type: 'section' as const, title: 'Chapter', children: [{ type: 'flow' as const, html }] })

test('numbers headings and footnotes before moving notes, and resolves forward links across sections', () => {
  const document = parseDocument({
    type: 'document',
    kind: 'book',
    mode: 'paginated',
    page: { paper: 'a5', margin: { blockStart: 10, blockEnd: 10, inlineStart: 10, inlineEnd: 10 } },
    title: 'Items',
    counters,
    style,
    children: [
      section(`<h1>Title ${marker}</h1><p>${reference}<span data-note="footnote">Note ${marker}</span>${verse}</p>`),
      section(`<p><em data-piece="word"><b id="target" data-counter="item" data-start="27"></b></em>${marker}${verse}</p>`),
    ],
  })
  const book = bookFromDocument(resolveEdition(document))
  const original = JSON.stringify(book)
  expect(resolveCounters(document)).toEqual([
    { counter: 'item', value: 1, text: 'A' },
    { counter: 'item', value: 2, text: 'B' },
    { counter: 'verse', value: 1, text: 'א' },
    { counter: 'item', id: 'target', value: 27, text: 'AA' },
    { counter: 'item', value: 28, text: 'AB' },
    { counter: 'verse', value: 1, text: 'א' },
  ])
  const view = bookView(book)
  for (const html of [view.html, view.flow, bookDocument(book, { build: 'galley' }).html]) {
    expect(html).toContain('href="#target">AA</a>')
    expect(html).toContain('class="segnavia-style-label">AB</span>')
  }
  expect(JSON.stringify(book)).toContain('data-counter')
  expect(JSON.stringify(book)).toBe(original)
})

test('printed sections count only selected content and preserve the authored document', () => {
  const document = parseDocument({
    type: 'document',
    kind: 'printed',
    counters,
    style,
    print: { paper: 'a4' },
    parentPages: [{ type: 'parentPage', name: 'body', geometry: {} }],
    parentRules: [{ parent: 'body' }],
    conditions: [{ type: 'condition', name: 'extra' }],
    editions: [
      { type: 'edition', name: 'short', conditions: [] },
      { type: 'edition', name: 'long', conditions: ['extra'] },
    ],
    defaultEdition: 'short',
    children: [section(`<p><em data-segnavia-condition="extra">${marker}</em>${marker}${verse}</p>`), section(`<p>${verse}${marker}</p>`)],
  })
  const original = JSON.stringify(document)
  expect(resolveCounters(document).map(({ text }) => text)).toEqual(['A', 'א', 'א', 'B'])
  const page = pageOrPrintedFromDocument(resolveEdition(document, 'long'))
  expect(JSON.stringify(page)).toContain('>C</span>')
  expect(JSON.stringify(document)).toBe(original)
})

test('refuses duplicate destinations and references without a marker', () => {
  const resolve = (html: string) =>
    resolveCounters(
      parseDocument({
        type: 'document',
        kind: 'book',
        mode: 'continuous',
        title: 'Items',
        counters,
        style,
        children: [section(html)],
      }),
    )
  expect(() => resolve(`<p>${reference}</p>`)).toThrow(/counter marker.*clear this refusal/)
  expect(() => resolve('<p><span id="x" data-counter="item"></span><b id="x"></b></p>')).toThrow(/Duplicate id x.*clear this refusal/)
})

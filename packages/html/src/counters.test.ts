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
    expect(html).toContain('href="#target"><bdi dir="ltr" data-segnavia-counter-number>AA</bdi></a>')
    expect(html).toContain('class="segnavia-style-label"><bdi dir="ltr" data-segnavia-counter-number>AB</bdi></span>')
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
    children: [
      section(`<p>${reference}<em data-segnavia-condition="extra">${marker}</em>${marker}${verse}</p>`),
      section(`<p>${verse}<span id="target" data-counter="item"></span></p>`),
    ],
  })
  const original = JSON.stringify(document)
  expect(resolveCounters(document).map(({ text }) => text)).toEqual(['A', 'א', 'א', 'B'])
  for (const [edition, number] of [
    ['short', 'B'],
    ['long', 'C'],
  ] as const) {
    const selected = resolveEdition(document, edition)
    expect(resolveCounters(selected).at(-1)?.text).toBe(number)
    const page = pageOrPrintedFromDocument(resolveEdition(parseDocument(selected)))
    const link = `href="#target"><bdi dir="ltr" data-segnavia-counter-number>${number}</bdi></a>`
    expect(JSON.stringify(page)).toContain(JSON.stringify(link).slice(1, -1))
  }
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

test('records count in place and only sections reset the verse counter', () => {
  const children = [
    section(`<p>${reference}${verse}</p>`),
    {
      type: 'record',
      title: 'First',
      template: 'row',
      values: { name: 'Ada' },
      children: [{ type: 'flow', html: `<p data-slot-value="name"></p>${verse}` }],
    },
    { type: 'record', title: 'Second', children: [{ type: 'flow', html: '<p id="target" data-counter="verse"></p>' }] },
  ]
  const input = {
    type: 'document',
    counters,
    style,
    children,
    templates: [
      {
        type: 'template',
        name: 'row',
        slots: [{ key: 'name', label: 'Name', type: 'text' }],
        html: '<article><div data-record-body></div></article>',
      },
    ],
  }
  const printed = parseDocument({
    ...input,
    kind: 'printed',
    print: { paper: 'a4' },
    parentPages: [{ type: 'parentPage', name: 'body', geometry: {} }],
    parentRules: [{ parent: 'body' }],
  })
  const document = parseDocument({
    ...input,
    kind: 'book',
    mode: 'paginated',
    title: 'Items',
    children: [{ type: 'part', name: 'Rows', children }],
    page: { paper: 'a5', margin: { blockStart: 10, blockEnd: 10, inlineStart: 10, inlineEnd: 10 } },
  })
  const book = bookFromDocument(resolveEdition(document))
  const view = bookView(book)
  for (const source of [printed, document]) {
    expect(resolveCounters(source).map(({ text }) => text)).toEqual(['א', 'ב', 'ג'])
  }
  const page = pageOrPrintedFromDocument(resolveEdition(printed))
  for (const html of [JSON.stringify(page), view.html, view.flow, bookDocument(book, { build: 'galley' }).html]) {
    expect(html).toContain('>ג</bdi></a>')
    expect(html).toContain('>ב</bdi>')
  }
})

test('part headings continue the counter and structural IDs share the marker namespace', () => {
  const resolve = (html: string) =>
    resolveCounters(
      parseDocument({
        type: 'document',
        kind: 'book',
        mode: 'continuous',
        title: 'Items',
        counters,
        style,
        children: [
          { ...section(verse), id: 'chapter' },
          { type: 'part', name: 'Part', id: 'part', html, children: [section(verse)] },
        ],
      }),
    )
  expect(resolve(verse).map(({ value }) => value)).toEqual([1, 2, 1])
  for (const id of ['chapter', 'part']) {
    expect(() => resolve(`<span id="${id}" data-counter="verse"></span>`)).toThrow(`Duplicate id ${id}`)
  }
  expect(() => resolve(`<span data-counter="item" data-start="${String(Number.MAX_SAFE_INTEGER)}"></span>${marker}`)).toThrow(
    /MAX_SAFE_INTEGER/,
  )
})

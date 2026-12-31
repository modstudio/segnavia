import { expect, test } from 'bun:test'
import type { DocumentInput } from '@segnavia/format'
import { bookDocument } from './book-document.ts'
import { printedPageDocument } from './printed-page-document.ts'

const margin = { blockStart: 14, blockEnd: 14, inlineStart: 14, inlineEnd: 14 }
const content = '<p class="segnavia-style-body">Chapter</p><p class="segnavia-style-caption">Caption</p>'
const shared = {
  type: 'document',
  style: {
    textStyles: {
      base: { kind: 'paragraph', color: '#111', fontSize: { value: 16, unit: 'pt' } },
      body: { kind: 'paragraph', basedOn: 'base' },
      caption: { kind: 'paragraph', color: '#383838' },
    },
  },
  styleSets: {
    red: { base: { color: '#c00', composer: 'paragraph' } },
    blue: { base: { color: '#00c', fontWeight: 700 } },
  },
  children: [
    { type: 'section', title: 'Red', styleSet: 'red', children: [{ type: 'flow', html: content }] },
    { type: 'section', title: 'Blue', styleSet: 'blue', opens: 'continue', children: [{ type: 'flow', html: content }] },
  ],
} satisfies Pick<DocumentInput, 'type' | 'style' | 'styleSets' | 'children'>

function checkSections(html: string) {
  expect(html).toContain('font-size:16pt;color:#c00')
  expect(html).toContain('font-size:16pt;font-weight:700;color:#00c')
  expect(html).toContain('segnavia-style-caption:where([data-segnavia-style-set="red"],[data-segnavia-style-set="red"] *){color:#383838}')
  expect(html).toContain('segnavia-style-caption:where([data-segnavia-style-set="blue"],[data-segnavia-style-set="blue"] *){color:#383838}')
  expect(html).toContain('--segnavia-composer:paragraph')
}

test('the paginated book sends each section’s inherited styles and document fallback to the composer', () => {
  const html = bookDocument(
    { ...shared, kind: 'book', title: 'Style sets', mode: 'paginated', page: { paper: 'a5', margin } },
    { nonce: 'held' },
  )
  expect(html).toContain('data-segnavia-style-set="red">Chapter')
  expect(html).toContain('data-segnavia-style-set="blue">Chapter')
  checkSections(html)
})

test('printed sections retain their style sets through Page lowering and frame construction', () => {
  const html = printedPageDocument(
    {
      ...shared,
      kind: 'printed',
      print: { paper: 'a5' },
      parentPages: [{ type: 'parentPage', name: 'body', geometry: { margin } }],
      parentRules: [{ parent: 'body' }],
    },
    { nonce: 'held' },
  )
  expect(html).toContain('data-segnavia-style-set="red">Chapter')
  expect(html).toContain('data-segnavia-style-set="blue">Chapter')
  checkSections(html)
})

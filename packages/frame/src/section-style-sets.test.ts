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
  const red = ':where([data-segnavia-style-set="red"],[data-segnavia-style-set="red"] *)'
  const blue = ':where([data-segnavia-style-set="blue"],[data-segnavia-style-set="blue"] *)'
  expect(html).toContain(`segnavia-style-body${red}{font-size:16pt;color:#c00;--segnavia-composer:paragraph}`)
  expect(html).toContain(`segnavia-style-body${blue}{font-size:16pt;font-weight:700;color:#00c}`)
  expect(html).toContain(`segnavia-style-caption${red}{color:#383838}`)
  expect(html).toContain(`segnavia-style-caption${blue}{color:#383838}`)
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

test('shared templates receive each section’s HTML passes and continued flows keep their own set', () => {
  const template = '<p class="segnavia-style-body">שלום</p><div data-region="main"></div>'
  const html = bookDocument(
    {
      ...shared,
      kind: 'book',
      title: 'Style sets',
      mode: 'paginated',
      page: { paper: 'a5', margin },
      templates: [{ type: 'template', name: 'layout', html: template }],
      styleSets: { ...shared.styleSets, red: { base: { languages: { he: { fontFamily: ['Hebrew'] } } } } },
      children: [
        ...shared.children,
        ...(['red', 'blue'] as const).map((styleSet) => ({
          type: 'section' as const,
          styleSet,
          template: 'layout',
          children: [{ type: 'page' as const, regions: { main: content } }],
        })),
      ],
    },
    { nonce: 'held' },
  )
  expect(html).toContain('data-segnavia-style-set="blue">Chapter')
  const templates = html
    .split('data-segnavia-template="layout"')
    .slice(1)
    .map((part) => part.split('data-region="main"')[0])
  const holders = Array.from(html.matchAll(/<div data-segnavia-templated-page="1"[^>]*>/g), (match) => match[0])
  expect(templates).toHaveLength(2)
  expect(holders).toHaveLength(2)
  for (const set of ['red', 'blue']) {
    const scope = `data-segnavia-style-set="${set}"`
    const source = templates.find((part) => part?.includes(scope))
    expect(source?.includes('data-segnavia-language')).toBe(set === 'red')
    expect(holders.some((holder) => holder.includes(scope))).toBeTrue()
  }
})

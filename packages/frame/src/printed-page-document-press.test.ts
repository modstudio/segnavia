import { expect, test } from 'bun:test'
import { Page } from '@segnavia/format'
import { resolvePrintedPageHtml } from '@segnavia/html'
import { printedPageValueDocument } from './printed-page-document.ts'

test('gives an unnamed composed press page a bleed-sized CSS page box', () => {
  const page = Page.parse({
    html: '<p>Body</p>',
    print: { paper: 'a4', bleed: 3, marks: true },
    printedPages: {
      parents: [{ name: 'body', margin: { blockStart: 20, blockEnd: 20, inlineStart: 15, inlineEnd: 10 } }],
      parentRules: [{ parent: 'body' }],
    },
  })
  const html = printedPageValueDocument(resolvePrintedPageHtml(page), { nonce: 'held' })
  expect(html).toContain('@page segnavia-page-1{size:216mm 303mm;margin:3mm}')
})

test('applies language styles to the RTL printed galley before composition', () => {
  const styled = Page.parse({
    lang: 'he',
    dir: 'rtl',
    print: { paper: 'a4' },
    printedPages: {
      parents: [
        {
          name: 'body',
          margin: { blockStart: 20, blockEnd: 20, inlineStart: 15, inlineEnd: 10 },
          regions: {
            head: { edge: 'blockStart', html: '<i>Inherited</i>' },
            foot: { edge: 'blockEnd', html: '<b data-motif="segnavia:head-template" data-motif-name="segnavia:folio"></b>' },
          },
        },
        { name: 'first', basedOn: 'body', margin: { blockStart: 30, blockEnd: 20, inlineStart: 15, inlineEnd: 10 } },
      ],
      parentRules: [{ when: { position: 'documentFirst' }, parent: 'first' }, { parent: 'body' }],
    },
    body: { html: '<p class="segnavia-style-body">hello.</p>' },
    style: { textStyles: { body: { kind: 'paragraph', languages: { en: { fontFamily: ['EnglishFace'] } } } } },
  })
  const html = printedPageValueDocument(resolvePrintedPageHtml(styled), { nonce: 'held' })
  expect(html).toContain(
    '<p class="segnavia-style-body" dir="rtl"><span lang="en" dir="ltr" data-segnavia-language="body:en">hello</span>.</p>',
  )
  expect(html).toContain('[data-segnavia-language="body:en"]{unicode-bidi:isolate;font-size:100%;font-family:EnglishFace')
})

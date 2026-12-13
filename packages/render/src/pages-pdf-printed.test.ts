import { expect, test } from 'bun:test'
import { Page } from '@segnavia/format'
import { prepareSlots, resolvePrintedPageHtml } from '@segnavia/html'
import { renderPagesPdf } from './pages-pdf.ts'

test('pagesPdf refuses identity imposition across differing printed section papers by the first pair', async () => {
  const page = resolvePrintedPageHtml(
    Page.parse({
      print: { paper: 'letter' },
      style: {
        pageGeometries: {
          wide: {
            paper: 'letter',
            orientation: 'landscape',
            margin: { blockStart: 10, blockEnd: 10, inlineStart: 10, inlineEnd: 10 },
          },
        },
      },
      printedPages: {
        parents: [{ name: 'body' }],
        parentRules: [{ parent: 'body' }],
        sections: [
          { id: 'one', pages: [{ html: '<p>One</p>' }] },
          { id: 'two', pageGeometry: 'wide', pages: [{ html: '<p>Two</p>' }] },
        ],
      },
    }),
  )
  const render = renderPagesPdf(
    [page],
    await prepareSlots(undefined),
    { imposition: { paper: 'letter', columns: 1, rows: 1, cell: { width: 215.9, height: 279.4 } } },
    {
      pagePdf: async () => ({ bytes: new Uint8Array() }),
      piecePdf: async () => ({ bytes: new Uint8Array() }),
      fontFaces: () => '',
      finish: async (pdf) => pdf,
    },
  )
  await expect(render).rejects.toThrow('page 1 geometry 215.9mm by 279.4mm and page 2 geometry 279.4mm by 215.9mm')
})

test('pagesPdf refuses a Document imposition together with a render-call imposition', async () => {
  const page = resolvePrintedPageHtml(
    Page.parse({
      html: '<p>Award</p>',
      print: { paper: { width: 120, height: 120, unit: 'mm' } },
      imposition: { paper: 'a3', columns: 2, rows: 2, cell: { width: 120, height: 120 }, fill: 'repeat' },
      printedPages: { parents: [{ name: 'body' }], parentRules: [{ parent: 'body' }] },
    }),
  )
  const render = renderPagesPdf(
    [page],
    await prepareSlots(undefined),
    { imposition: { paper: 'a3', columns: 2, rows: 2, cell: { width: 120, height: 120 } } },
    {
      pagePdf: async () => ({ bytes: new Uint8Array() }),
      piecePdf: async () => ({ bytes: new Uint8Array() }),
      fontFaces: () => '',
      finish: async (pdf) => pdf,
    },
  )
  await expect(render).rejects.toThrow(
    "The Document already declares an imposition. Remove the render call's imposition, or the Document's.",
  )
})

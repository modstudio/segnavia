import { expect, test } from 'bun:test'
import { Page } from '@segnavia/format'
import { prepareSlots, resolvePageHtml, resolvePrintedPageHtml } from '@segnavia/html'
import { PDFDocument } from 'pdf-lib'
import { renderPagesPdf } from './pages-pdf.ts'
import { pageContent } from './pdf-content.test-helper.ts'
import { pt } from './pdf-geometry.ts'
import { markPdfPage, placedPdfIdentities } from './pdf-xobject-identities.test-helper.ts'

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
  const refusal = await render.then(
    () => undefined,
    (error: unknown) => error,
  )
  expect(refusal).toMatchObject({
    message: "The Document already declares an imposition. Remove the render call's imposition, or the Document's.",
  })
})

test('pagesPdf composes a printed Document once and repeats its page through the Document imposition', async () => {
  const page = resolvePrintedPageHtml(
    Page.parse({
      html: '<p>Award</p>',
      print: { paper: { width: 120, height: 120, unit: 'mm' } },
      imposition: { paper: 'a3', columns: 2, rows: 2, cell: { width: 120, height: 120 }, fill: 'repeat' },
      printedPages: { parents: [{ name: 'body' }], parentRules: [{ parent: 'body' }] },
    }),
  )
  let compositions = 0
  const output = await renderPagesPdf(
    [page],
    await prepareSlots(undefined),
    {},
    {
      pagePdf: async () => {
        compositions += 1
        const document = await PDFDocument.create()
        document.addPage([pt(120), pt(120)]).drawText('Award')
        return { bytes: await document.save() }
      },
      piecePdf: async () => ({ bytes: new Uint8Array() }),
      fontFaces: () => '',
      finish: async (pdf) => pdf,
    },
  )
  expect(compositions).toBe(1)
  expect((await PDFDocument.load(output)).getPageCount()).toBe(1)
  expect((await pageContent(output)).match(/\sDo\b/g)).toHaveLength(4)
})

test('pagesPdf places plain and composed printed pages in one sequence', async () => {
  const plain = (name: string) =>
    resolvePageHtml(Page.parse({ html: `<p>${name}</p>`, print: { paper: { width: 120, height: 120, unit: 'mm' } } }))
  const composed = resolvePrintedPageHtml(
    Page.parse({
      html: '<p>Composed</p>',
      print: { paper: { width: 120, height: 120, unit: 'mm' } },
      printedPages: { parents: [{ name: 'body' }], parentRules: [{ parent: 'body' }] },
    }),
  )
  const source = async (identities: string[]) => {
    const document = await PDFDocument.create()
    for (const identity of identities) markPdfPage(document, document.addPage([pt(120), pt(120)]), identity)
    return document.save()
  }
  let plainIndex = 0
  const output = await renderPagesPdf(
    [plain('First plain'), composed, plain('Last plain')],
    await prepareSlots(undefined),
    { imposition: { paper: 'a3', columns: 2, rows: 2, cell: { width: 120, height: 120 } } },
    {
      pagePdf: async () => ({ bytes: await source(['p1', 'p2', 'p3']) }),
      piecePdf: async () => ({ bytes: await source([`plain-${String(++plainIndex)}`]) }),
      fontFaces: () => '',
      finish: async (pdf) => pdf,
    },
  )
  expect((await PDFDocument.load(output)).getPageCount()).toBe(2)
  expect(await placedPdfIdentities(output, 0)).toEqual(['plain-1', 'p1', 'p2', 'p3'])
  expect(await placedPdfIdentities(output, 1)).toEqual(['plain-2'])
})

test('pagesPdf reports differing printed press geometry as a render refusal', async () => {
  const printed = (bleed: number) =>
    resolvePrintedPageHtml(
      Page.parse({
        html: '<p>Flow</p>',
        print: { paper: { width: 120, height: 120, unit: 'mm' }, bleed },
        printedPages: { parents: [{ name: 'body' }], parentRules: [{ parent: 'body' }] },
      }),
    )
  const render = renderPagesPdf(
    [printed(3), printed(0)],
    await prepareSlots(undefined),
    { imposition: { paper: 'a3', columns: 2, rows: 1, cell: { width: 120, height: 120 } } },
    {
      pagePdf: async () => ({ bytes: new Uint8Array() }),
      piecePdf: async () => ({ bytes: new Uint8Array() }),
      fontFaces: () => '',
      finish: async (pdf) => pdf,
    },
  )
  const refusal = await render.then(
    () => undefined,
    (error: unknown) => error,
  )
  expect(refusal).toMatchObject({
    name: 'RenderRefusedError',
    message:
      'Page 2 has print.bleed 0 mm but page 1 has 3 mm. ' +
      "Set every page's print.bleed to one value, or print without imposition, to clear this refusal.",
  })
})

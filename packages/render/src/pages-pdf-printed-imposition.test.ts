import { expect, test } from 'bun:test'
import { Imposition, impose, impositionBoxes, type OutlineSource, Page } from '@segnavia/format'
import { resolvePrintedPageHtml } from '@segnavia/html'
import { PDFDict, PDFDocument, PDFName, StandardFonts } from 'pdf-lib'
import { composePrintedImpositionPdf, printedPdfPieces } from './pages-pdf-printed-imposition.ts'
import { pageContent } from './pdf-content.test-helper.ts'
import { pdfBox, pt } from './pdf-geometry.ts'
import { addPdfOutline } from './pdf-outline.ts'
import { readPdfOutline } from './pdf-outline-read.ts'
import { markPdfPage, placedPdfIdentities } from './pdf-xobject-identities.test-helper.ts'

const printed = resolvePrintedPageHtml(
  Page.parse({
    html: '<p>Award</p>',
    print: { paper: { width: 120, height: 120, unit: 'mm' } },
    printedPages: { parents: [{ name: 'body' }], parentRules: [{ parent: 'body' }] },
  }),
)

async function composedPages(count: number): Promise<Uint8Array> {
  const document = await PDFDocument.create()
  const font = await document.embedFont(StandardFonts.Helvetica)
  for (let index = 0; index < count; index += 1) {
    const page = document.addPage([pt(120), pt(120)])
    page.drawText(`Award ${String(index + 1)}`, { font })
    markPdfPage(document, page, `award-${String(index + 1)}`)
  }
  return document.save()
}

function fontObjectCount(document: PDFDocument): number {
  return [...document.context.enumerateIndirectObjects()].filter(([, object]) => {
    return object instanceof PDFDict && object.get(PDFName.of('Type'))?.toString() === '/Font'
  }).length
}

async function outlinedPages(count: number): Promise<{ bytes: Uint8Array; source: OutlineSource }> {
  const document = await PDFDocument.create()
  const pages = Array.from({ length: count }, (_, index) => {
    const page = document.addPage([pt(120), pt(120)])
    markPdfPage(document, page, `outlined-${String(index + 1)}`)
    return page
  })
  document.catalog.set(
    PDFName.of('Dests'),
    document.context.obj(
      Object.fromEntries(pages.map((page, index) => [`heading-${String(index + 1)}`, [page.ref, PDFName.of('XYZ'), 0, 100, null]])),
    ),
  )
  const blocks = pages.map((_, index) => `heading-${String(index + 1)}`)
  return {
    bytes: await document.save(),
    source: {
      direction: 'ltr',
      depth: 6,
      blocks,
      headings: blocks.map((id, index) => ({
        id,
        block: id,
        level: 1,
        title: `Heading ${String(index + 1)}`,
        listed: { contents: true, outline: true },
      })),
    },
  }
}

function frontBoxes(imposition: Imposition) {
  const boxes = impositionBoxes(imposition)[0]
  if (!boxes) throw new Error('the imposition has no front-side boxes')
  return boxes
}

test('a repeat imposition draws one composed printed page into every cell with one font resource', async () => {
  const imposition = Imposition.parse({
    paper: 'a3',
    columns: 2,
    rows: 2,
    cell: { width: 120, height: 120 },
    fill: 'repeat',
  })
  const bytes = await composePrintedImpositionPdf([{ page: printed, bytes: await composedPages(1), name: 'award' }], imposition)
  const output = await PDFDocument.load(bytes)
  expect(output.getPageCount()).toBe(1)
  expect((await pageContent(bytes)).match(/\sDo\b/g)).toHaveLength(4)
  expect(await placedPdfIdentities(bytes)).toEqual(['award-1', 'award-1', 'award-1', 'award-1'])
  expect(fontObjectCount(output)).toBe(1)
})

test('a composed page without print paper refuses with the shared remedy', async () => {
  const withoutPrint = { ...printed, print: undefined }
  const imposition = Imposition.parse({ paper: 'a3', columns: 1, rows: 1, cell: { width: 120, height: 120 } })
  const rendering = composePrintedImpositionPdf([{ page: withoutPrint, bytes: await composedPages(1), name: 'flow' }], imposition)
  const refusal = await rendering.then(
    () => undefined,
    (error: unknown) => error,
  )
  expect(refusal).toMatchObject({
    message:
      'A composed page needs print paper before it can be placed on an imposed sheet; ' +
      'declare print.paper on the page, or print without imposition.',
  })
})

test('sequence imposition keeps all composed pages on one sheet and declares its press boxes', async () => {
  const imposition = Imposition.parse({
    paper: 'a3',
    columns: 2,
    rows: 2,
    cell: { width: 120, height: 120 },
    dir: 'rtl',
  })
  const bytes = await composePrintedImpositionPdf([{ page: printed, bytes: await composedPages(4), name: 'flow' }], imposition)
  const output = await PDFDocument.load(bytes)
  const page = output.getPage(0)
  const expected = frontBoxes(imposition)
  expect(page.getTrimBox()).toEqual(pdfBox(expected.trim, 420))
  expect(page.getBleedBox()).toEqual(pdfBox(expected.bleedBox, 420))
  expect((await pageContent(bytes)).match(/\sDo\b/g)).toHaveLength(4)
  expect(await placedPdfIdentities(bytes)).toEqual(['award-1', 'award-2', 'award-3', 'award-4'])
  expect(fontObjectCount(output)).toBe(1)

  const imposed = impose(imposition, 4)
  const pieces = printedPdfPieces(
    [{ page: printed, bytes: await composedPages(4), name: 'flow' }],
    [4],
    imposed.placements.map((placement, index) => ({ inputPage: 0, composedPage: index + 1, total: 4, placement })),
  )
  expect(pieces.slice(0, 2)).toMatchObject([
    { sourcePage: 0, placements: [{ placement: imposed.placements[0] }] },
    { sourcePage: 1, placements: [{ placement: imposed.placements[1] }] },
  ])
  const firstRow = imposed.placements.slice(0, 2).map(({ trim }) => trim.x)
  expect(firstRow).toEqual([...firstRow].sort((left, right) => right - left))
})

test('marked printed pages align their bleed box to corner and interior trims in millimeters', async () => {
  const marked = resolvePrintedPageHtml(
    Page.parse({
      html: '<p>Award</p>',
      print: { paper: { width: 120, height: 120, unit: 'mm' }, bleed: 3, marks: true },
      printedPages: { parents: [{ name: 'body' }], parentRules: [{ parent: 'body' }] },
    }),
  )
  const imposition = Imposition.parse({
    paper: 'a3',
    columns: 2,
    rows: 2,
    cell: { width: 120, height: 120 },
    gap: { column: 5, row: 5 },
    fill: 'repeat',
  })
  const imposed = impose(imposition, 1, { bleed: 3 })
  const composed = imposed.placements.map((placement) => ({ inputPage: 0, composedPage: 1, total: 1, placement }))
  const piece = printedPdfPieces([{ page: marked, bytes: await composedPages(1), name: 'marked' }], [1], composed)[0]
  const corner = piece?.placements[0]
  const interior = piece?.placements[3]
  expect(corner?.layout.paper).toEqual({ x: -3, y: -3, width: 126, height: 126 })
  expect(corner?.placement.bleedBox).toEqual({ x: 0, y: 0, width: 122.5, height: 122.5 })
  expect(interior?.layout.paper).toEqual({ x: 122, y: 122, width: 126, height: 126 })
  expect(interior?.placement.bleedBox).toEqual({ x: 122.5, y: 122.5, width: 125.5, height: 125.5 })
})

test('imposed printed outlines target the front sheet holding each composed page', async () => {
  const source = await outlinedPages(5)
  const identity = Imposition.parse({
    paper: { width: 120, height: 120, unit: 'mm' },
    columns: 1,
    rows: 1,
    cell: { width: 120, height: 120 },
  })
  const identityBytes = await composePrintedImpositionPdf(
    [{ page: printed, bytes: source.bytes, name: 'outlined', outlineSource: source.source }],
    identity,
  )
  const unimposed = await addPdfOutline(source.bytes, source.source)
  expect(readPdfOutline(await PDFDocument.load(identityBytes)).map(({ destination }) => destination?.page)).toEqual(
    readPdfOutline(await PDFDocument.load(unimposed)).map(({ destination }) => destination?.page),
  )

  const sequence = Imposition.parse({ paper: 'a3', columns: 2, rows: 2, cell: { width: 120, height: 120 } })
  const sequenceBytes = await composePrintedImpositionPdf(
    [{ page: printed, bytes: source.bytes, name: 'outlined', outlineSource: source.source }],
    sequence,
  )
  expect(readPdfOutline(await PDFDocument.load(sequenceBytes)).map(({ destination }) => destination?.page)).toEqual([1, 1, 1, 1, 2])
})

test('two hundred composed pages impose in record order onto fifty sheets', async () => {
  const imposition = Imposition.parse({ paper: 'a3', columns: 2, rows: 2, cell: { width: 120, height: 120 } })
  const bytes = await composePrintedImpositionPdf([{ page: printed, bytes: await composedPages(200), name: 'awards' }], imposition)
  const output = await PDFDocument.load(bytes)
  expect(output.getPageCount()).toBe(50)
  expect(await placedPdfIdentities(bytes, 0)).toEqual(['award-1', 'award-2', 'award-3', 'award-4'])
  expect(await placedPdfIdentities(bytes, 49)).toEqual(['award-197', 'award-198', 'award-199', 'award-200'])
})

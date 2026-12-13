import { expect, test } from 'bun:test'
import { Imposition, impositionBoxes, Page } from '@segnavia/format'
import { resolvePrintedPageHtml } from '@segnavia/html'
import { PDFDict, PDFDocument, PDFName, StandardFonts } from 'pdf-lib'
import { composePrintedImpositionPdf } from './pages-pdf-printed-imposition.ts'
import { pageContent } from './pdf-content.test-helper.ts'
import { pdfBox, pt } from './pdf-geometry.ts'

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
    document.addPage([pt(120), pt(120)]).drawText(`Award ${String(index + 1)}`, { font })
  }
  return document.save()
}

function fontObjectCount(document: PDFDocument): number {
  return [...document.context.enumerateIndirectObjects()].filter(([, object]) => {
    return object instanceof PDFDict && object.get(PDFName.of('Type'))?.toString() === '/Font'
  }).length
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
  expect(fontObjectCount(output)).toBe(1)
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
  expect(fontObjectCount(output)).toBe(1)
})

test('two hundred composed pages impose in record order onto fifty sheets', async () => {
  const imposition = Imposition.parse({ paper: 'a3', columns: 2, rows: 2, cell: { width: 120, height: 120 } })
  const bytes = await composePrintedImpositionPdf([{ page: printed, bytes: await composedPages(200), name: 'awards' }], imposition)
  const output = await PDFDocument.load(bytes)
  expect(output.getPageCount()).toBe(50)
  for (let index = 0; index < 50; index += 1) {
    expect((await pageContent(bytes, index)).match(/\sDo\b/g)).toHaveLength(4)
  }
})

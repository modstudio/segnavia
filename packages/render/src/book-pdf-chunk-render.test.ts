import { expect, test } from 'bun:test'
import { Book, Plan, PlanPage } from '@segnavia/format'
import { PDFArray, PDFDocument, PDFName, type PDFPage, PDFString } from 'pdf-lib'
import { pdfAnnotationDestination } from './book-destinations.ts'
import { chunkedOverflow, joinBookChunks } from './book-pdf-chunk-render.ts'
import { pt } from './pdf-geometry.ts'

function printedChunk(name: string, clippedEnd: number, paperElements: { start: number; end: number }, locators: string[]) {
  return {
    chunk: { name, first: 1, last: 1 },
    printed: {
      bytes: new Uint8Array(),
      paperElements,
      overflow: {
        part: 'body' as const,
        pageWidth: 400,
        extent: 400 + clippedEnd,
        clippedStart: 0,
        clippedEnd,
        elements: locators.map((locator) => ({ locator, clippedStart: 0, clippedEnd })),
        scale: 1,
      },
    },
  }
}

const locators = (chunks: Parameters<typeof chunkedOverflow>[0]) => chunkedOverflow(chunks).elements.map(({ locator }) => locator)

test('reports elements before and after the papers once, around the papers of every chunk', () => {
  const chunks = [
    printedChunk('one', 5, { start: 1, end: 2 }, ['body', 'one-a', 'footer']),
    printedChunk('two', 9, { start: 1, end: 3 }, ['body', 'two-a', 'two-b', 'footer']),
    printedChunk('three', 0, { start: 1, end: 1 }, ['body', 'footer']),
  ]
  expect(locators(chunks)).toEqual(['body', 'one-a', 'two-a', 'two-b', 'footer'])
  expect(chunkedOverflow(chunks)).toMatchObject({ extent: 409, clippedEnd: 9 })
})

test('keeps the first twenty elements of the whole book', () => {
  const papers = Array.from({ length: 19 }, (_, index) => `two-${String(index)}`)
  const chunks = [
    printedChunk('one', 5, { start: 1, end: 2 }, ['body', 'one-a', 'footer']),
    printedChunk('two', 9, { start: 1, end: 20 }, ['body', ...papers]),
  ]
  expect(locators(chunks)).toEqual(['body', 'one-a', ...papers.slice(0, 18)])
})

const PLATE = { width: 120, height: 200 }
const LETTER = { width: 215.9, height: 279.4 }

const book = Book.parse({
  title: 'Joined',
  mode: 'paginated',
  page: { paper: 'letter', margin: { blockStart: 10, blockEnd: 10, inlineStart: 10, inlineEnd: 10 } },
  style: {
    pageGeometries: {
      plate: {
        paper: { ...PLATE, unit: 'mm' },
        orientation: 'portrait',
        margin: { blockStart: 10, blockEnd: 10, inlineStart: 10, inlineEnd: 10 },
      },
    },
  },
  body: [{ id: 'one', html: '<h1>One</h1>' }],
})

function plannedPage(pageGeometry?: string) {
  return PlanPage.parse({
    flow: 'one',
    sequence: 'body',
    blank: false,
    kind: 'body',
    role: 'body',
    number: 1,
    windows: [],
    notes: [],
    sectionOpening: false,
    variables: {},
    parent: 'default',
    face: 'recto',
    side: 'right',
    fingerprint: 'one',
    ...(pageGeometry === undefined ? {} : { pageGeometry }),
  })
}

const pages = [plannedPage(), plannedPage('plate'), plannedPage()]
const plan = Plan.parse({
  version: 10,
  fingerprint: 'test',
  breaks: [],
  pages,
  folios: ['i', '1', '2'],
  folioPrints: pages.map(() => null),
  numberingTotals: pages.map(() => ''),
  total: '',
  documentFolios: pages.map(() => null),
  documentTotal: '',
  recordTotals: {},
  records: {},
})

/** A chunk as Chromium prints it: whole-point pages, a destination on its last page, and a link to a name. */
async function chunkPrint(papers: readonly { width: number; height: number }[], destination: string, link: string): Promise<Uint8Array> {
  const document = await PDFDocument.create()
  for (const paper of papers) document.addPage([Math.round(pt(paper.width)), Math.round(pt(paper.height))])
  const [first] = document.getPages()
  const last = document.getPages().at(-1)
  if (!first || !last) throw new Error('A chunk needs a page.')
  document.catalog.set(PDFName.of('Dests'), document.context.obj({ [destination]: [last.ref, 'XYZ', 0, 100, 0] }))
  const annotation = { Type: 'Annot', Subtype: 'Link', Rect: [10, 10, 80, 30], Dest: PDFString.of(link) }
  first.node.set(PDFName.of('Annots'), document.context.obj([annotation]))
  return document.save()
}

async function joined(second: readonly { width: number; height: number }[]): Promise<PDFDocument> {
  const one = printedChunk('front', 0, { start: 0, end: 0 }, [])
  const two = printedChunk('body', 0, { start: 0, end: 0 }, [])
  const chunks = [
    { chunk: { name: 'front', first: 1, last: 1 }, printed: { ...one.printed, bytes: await chunkPrint([LETTER], 'cover', 'last') } },
    { chunk: { name: 'body', first: 2, last: 3 }, printed: { ...two.printed, bytes: await chunkPrint(second, 'last', 'cover') } },
  ]
  return PDFDocument.load(await joinBookChunks(book, { plan, chunks }))
}

function linkedPage(document: PDFDocument, page: PDFPage): number | undefined {
  const annotations = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray)
  return annotations && pdfAnnotationDestination(document, annotations.get(0), new Map())?.destination?.page
}

test('joins chunks with each page on its planned paper and links that reach the other chunk', async () => {
  const document = await joined([PLATE, LETTER])
  const sizes = document.getPages().map((page) => page.getSize())
  for (const [index, paper] of [LETTER, PLATE, LETTER].entries()) {
    expect(sizes[index]?.width).toBeCloseTo(pt(paper.width), 2)
    expect(sizes[index]?.height).toBeCloseTo(pt(paper.height), 2)
  }
  const linked = document.getPages().map((page) => linkedPage(document, page))
  expect(linked).toEqual([3, 1, undefined])
})

test('names the page of the whole plan when a chunk prints on the wrong paper', async () => {
  const refusal = await joined([PLATE, PLATE]).then(
    () => 'joined',
    (error: unknown) => String(error),
  )
  expect(refusal).toContain('Plan page 3')
})

import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import type { DocumentInput } from '@segnavia/format'
import type { Renderer } from '@segnavia/render'
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, type PDFObject } from 'pdf-lib'
import { annotationDestinations, pdfOutlineItems, pdfPageLabels } from './book-pdf-readback.ts'

type Check = (what: string, ok: boolean, detail?: string) => void

function lessonHtml(part: number, lesson: number): string {
  const reference = part === 1 && lesson === 0 ? '<p>See the last topic on page <a href="#last-topic" data-ref="page"></a>.</p>' : ''
  const id = part === 3 && lesson === 5 ? ' id="last-topic"' : ''
  const paragraphs = '<p>Lesson text runs across the page for the reader.</p>'.repeat(1 + (((part - 1) * 7 + lesson * 3) % 9))
  return `${reference}<article><h2${id}>Lesson ${String(part)}.${String(lesson + 1)}</h2>${paragraphs}</article>`
}

const PARTS = [1, 2, 3]

function fixtureParts(): DocumentInput['children'] {
  return PARTS.map((part) => ({
    type: 'part' as const,
    id: `chunk-part-${String(part)}`,
    name: 'part',
    title: `Part ${String(part)}`,
    opens: 'recto' as const,
    html:
      `<div style="block-size:var(--segnavia-text-height);display:flex;flex-direction:column;justify-content:center">` +
      `<h1 style="line-height:1">Part ${String(part)}</h1></div><p>PART-CONTINUATION-${String(part)}</p>`,
    children: Array.from({ length: 6 }, (_, lesson) => ({
      type: 'section' as const,
      id: `chunk-lesson-${String(part)}-${String(lesson + 1)}`,
      title: `Lesson ${String(part)}.${String(lesson + 1)}`,
      opens: lesson === 0 ? ('any' as const) : ('continue' as const),
      children: [
        {
          type: 'flow' as const,
          html: lessonHtml(part, lesson),
        },
      ],
    })),
  }))
}

function fixture(): DocumentInput {
  return {
    type: 'document',
    kind: 'book',
    metadata: { title: 'Chunk equivalence', authors: ['Verifier'] },
    mode: 'paginated',
    settings: { lang: 'en' },
    page: { paper: 'letter', margin: { blockStart: 18, blockEnd: 18, inlineStart: 20, inlineEnd: 16 } },
    numbering: { frontMatter: 'roman-lower' },
    rectoOpenings: true,
    outline: { depth: 3 },
    children: [
      {
        type: 'division',
        name: 'front',
        children: [
          {
            type: 'section',
            id: 'chunk-cover',
            title: 'Title',
            children: [
              {
                type: 'flow',
                html: '<div style="min-height:210mm;display:flex;align-items:center"><h1>Chunk equivalence</h1></div>',
              },
            ],
          },
          { type: 'contents', title: 'Contents' },
        ],
      },
      { type: 'division', name: 'body', children: fixtureParts() },
    ],
  }
}

function pageText(file: string): string[] {
  return execFileSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8' })
    .split('\f')
    .slice(0, -1)
    .map((text) => text.replace(/\s+/g, ' ').trim())
}

/** Every page's words with their boxes, as `pdftotext -bbox` writes them. */
function pageBoxMarkup(file: string): string[] {
  return execFileSync('pdftotext', ['-bbox', file, '-'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    .split('<page ')
    .slice(1)
}

/** The word boxes alone, so two prints compare by position as well as by text. */
function pageWordBoxes(file: string): string[] {
  return pageBoxMarkup(file).map((page) => (page.match(/<word .*?<\/word>/g) ?? []).join('\n'))
}

function partOpenerPages(pages: string[]): number[] {
  return PARTS.map((part) => pages.findIndex((text) => text.includes(`Part ${String(part)}`) && !text.includes('Contents')))
}

function partHeadingCenters(file: string, openers: number[]): number[] {
  const pages = pageBoxMarkup(file)
  return openers.flatMap((opener) => {
    const word = /<word xMin="[^"]+" yMin="([^"]+)" xMax="[^"]+" yMax="([^"]+)">Part<\/word>/.exec(pages[opener] ?? '')
    return word ? [(Number(word[1]) + Number(word[2])) / 2] : []
  })
}

function continuationTops(file: string, openers: number[]): number[] {
  const pages = pageBoxMarkup(file)
  return openers.flatMap((opener, index) => {
    const marker = `PART-CONTINUATION-${String(PARTS[index])}`
    const word = new RegExp(`<word xMin="[^"]+" yMin="([^"]+)" xMax="[^"]+" yMax="[^"]+">${marker}</word>`).exec(pages[opener + 1] ?? '')
    return word ? [Number(word[1])] : []
  })
}

// The page's block margins are equal, so the text area's center is the page's. pdftotext reports the glyph box, whose
// ascent and descent are not centered on the line box, so the tolerance allows a few points; an opener that lost its
// lead sits at the top of the text area, hundreds of points away.
function verifyOpeningLead(check: Check, files: { single: string; chunked: string }, texts: { single: string[]; chunked: string[] }): void {
  const textAreaCenter = 792 / 2
  const singleOpeners = partOpenerPages(texts.single)
  const chunkedOpeners = partOpenerPages(texts.chunked)
  const singleCenters = partHeadingCenters(files.single, singleOpeners)
  const chunkedCenters = partHeadingCenters(files.chunked, chunkedOpeners)
  check(
    'centered Part openers stay centered in one print and chunks',
    singleCenters.length === PARTS.length &&
      chunkedCenters.length === PARTS.length &&
      [...singleCenters, ...chunkedCenters].every((center) => Math.abs(center - textAreaCenter) <= 4),
    JSON.stringify({ textAreaCenter, singleOpeners, singleCenters, chunkedOpeners, chunkedCenters }),
  )
  check(
    'centered Part continuation text starts on the following page in one print and chunks',
    [
      { pages: texts.single, openers: singleOpeners },
      { pages: texts.chunked, openers: chunkedOpeners },
    ].every(({ pages, openers }) =>
      PARTS.every((part, index) => {
        const opener = openers[index] ?? -1
        return opener >= 0 && pages[opener + 1]?.includes(`PART-CONTINUATION-${String(part)}`) === true
      }),
    ),
    JSON.stringify({ singleOpeners, chunkedOpeners }),
  )
  const textAreaTop = (18 / 25.4) * 72
  const singleTops = continuationTops(files.single, singleOpeners)
  const chunkedTops = continuationTops(files.chunked, chunkedOpeners)
  check(
    'the page after a centered Part opener starts at its first line in one print and chunks',
    singleTops.length === PARTS.length &&
      chunkedTops.length === PARTS.length &&
      [...singleTops, ...chunkedTops].every((top) => Math.abs(top - textAreaTop) <= 8),
    JSON.stringify({ textAreaTop, singleTops, chunkedTops }),
  )
}

function fontFamilies(document: PDFDocument): string[] {
  const names = new Set<string>()
  for (const page of document.getPages()) {
    const resources = page.node.lookupMaybe(PDFName.of('Resources'), PDFDict)
    const fonts = resources?.lookupMaybe(PDFName.of('Font'), PDFDict)
    if (!fonts) continue
    for (const [, value] of fonts.entries()) {
      const font = document.context.lookup(value)
      if (!(font instanceof PDFDict)) continue
      const base = font.lookupMaybe(PDFName.of('BaseFont'), PDFName)?.toString().slice(1)
      if (base) names.add(base.replace(/^[A-Z]{6}\+/, ''))
    }
  }
  return [...names].sort()
}

// Names the first page whose text differs, with the words around the first difference.
function firstTextDifference(single: readonly string[], chunked: readonly string[]): string {
  const page = Array.from({ length: Math.max(single.length, chunked.length) }, (_, index) => index).find(
    (index) => single[index] !== chunked[index],
  )
  if (page === undefined) return ''
  const left = single[page] ?? ''
  const right = chunked[page] ?? ''
  let at = 0
  while (at < left.length && left[at] === right[at]) at += 1
  const start = Math.max(0, at - 80)
  return `page ${String(page + 1)}: single "${left.slice(start, at + 160)}" chunked "${right.slice(start, at + 160)}"`
}

function same(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}

interface StructureFacts {
  elements: number
  annotationParents: number
  pageElements: (number | null)[]
  missingPageParents: number[]
}

function structureParentEntries(document: PDFDocument, root: PDFDict): Map<number, PDFObject> {
  const entries = new Map<number, PDFObject>()
  const read = (object: PDFObject | undefined): void => {
    if (!object) return
    const tree = document.context.lookup(object, PDFDict)
    const numbers = tree.lookupMaybe(PDFName.of('Nums'), PDFArray)
    if (numbers) {
      for (let index = 0; index < numbers.size(); index += 2)
        entries.set(numbers.lookup(index, PDFNumber).asNumber(), numbers.get(index + 1))
    }
    const kids = tree.lookupMaybe(PDFName.of('Kids'), PDFArray)
    if (kids) for (let index = 0; index < kids.size(); index += 1) read(kids.get(index))
  }
  read(root.get(PDFName.of('ParentTree')))
  return entries
}

function structureFacts(document: PDFDocument): StructureFacts {
  const root = document.catalog.lookup(PDFName.of('StructTreeRoot'), PDFDict)
  const seen = new Set<PDFObject>()
  let elements = 0
  const visit = (object: PDFObject | undefined): void => {
    if (!object || seen.has(object)) return
    seen.add(object)
    const resolved = document.context.lookup(object)
    if (resolved instanceof PDFArray) {
      for (let index = 0; index < resolved.size(); index += 1) visit(resolved.get(index))
      return
    }
    if (!(resolved instanceof PDFDict)) return
    if (resolved.lookupMaybe(PDFName.of('Type'), PDFName)?.toString() === '/StructElem') elements += 1
    visit(resolved.get(PDFName.of('K')))
  }
  visit(root.get(PDFName.of('K')))
  const parentEntries = structureParentEntries(document, root)
  let annotationParents = 0
  const pageElements = document.getPages().map((page) => {
    const annotations = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray)
    if (annotations) {
      for (let index = 0; index < annotations.size(); index += 1) {
        const annotation = document.context.lookup(annotations.get(index), PDFDict)
        if (annotation.has(PDFName.of('StructParent'))) annotationParents += 1
      }
    }
    const parent = page.node.lookupMaybe(PDFName.of('StructParents'), PDFNumber)?.asNumber()
    if (parent === undefined) return null
    const entry = parentEntries.get(parent)
    if (!entry) return -1
    const array = document.context.lookup(entry, PDFArray)
    let count = 0
    for (let index = 0; index < array.size(); index += 1) {
      const element = document.context.lookup(array.get(index))
      if (element instanceof PDFDict && element.lookupMaybe(PDFName.of('Type'), PDFName)?.toString() === '/StructElem') count += 1
    }
    return count
  })
  const missingPageParents = pageElements.flatMap((count, index) => (count === -1 ? [index + 1] : []))
  return { elements, annotationParents, pageElements, missingPageParents }
}

function verifyWordBoxes(check: Check, singleFile: string, chunkedFile: string): void {
  const singleBoxes = pageWordBoxes(singleFile)
  const chunkedBoxes = pageWordBoxes(chunkedFile)
  check(
    'chunked Book words stand where one print sets them',
    singleBoxes.some((page) => page !== '') && same(chunkedBoxes, singleBoxes),
    firstTextDifference(singleBoxes, chunkedBoxes),
  )
}

export async function verifyBookPdfChunks(renderer: Renderer, work: string, check: Check): Promise<void> {
  const book = fixture()
  const singleBytes = await renderer.bookPdf(book, { effects: false })
  const chunkedBytes = await renderer.bookPdf(book, { chunks: 'parts', effects: false })
  const singleFile = path.join(work, 'book-chunks-single.pdf')
  const chunkedFile = path.join(work, 'book-chunks-parts.pdf')
  writeFileSync(singleFile, singleBytes)
  writeFileSync(chunkedFile, chunkedBytes)
  const single = await PDFDocument.load(singleBytes)
  const chunked = await PDFDocument.load(chunkedBytes)
  const singleText = pageText(singleFile)
  const chunkedText = pageText(chunkedFile)
  const singleBlanks = singleText.flatMap((text, index) => (text === '' ? [index + 1] : []))
  const chunkedBlanks = chunkedText.flatMap((text, index) => (text === '' ? [index + 1] : []))
  verifyOpeningLead(check, { single: singleFile, chunked: chunkedFile }, { single: singleText, chunked: chunkedText })

  check('chunked Book page count matches one print', chunked.getPageCount() === single.getPageCount())
  check('chunked Book page labels match one print', same(pdfPageLabels(chunked), pdfPageLabels(single)))
  const singleOutline = pdfOutlineItems(single)
  const chunkedOutline = pdfOutlineItems(chunked)
  check(
    'chunked Book outline titles, depths and pages match one print',
    same(chunkedOutline, singleOutline) && singleOutline.every(({ page }) => page > 0),
  )
  check('chunked Book automatic blank pages match one print', singleBlanks.length > 0 && same(chunkedBlanks, singleBlanks))
  check('chunked Book embedded font families match one print', same(fontFamilies(chunked), fontFamilies(single)))
  check(
    'chunked Book Contents and cross-Part reference numbers match one print',
    same(chunkedText, singleText) && chunkedText.join(' ').includes('See the last topic on page'),
    firstTextDifference(singleText, chunkedText),
  )
  verifyWordBoxes(check, singleFile, chunkedFile)
  const singleDestinations = annotationDestinations(single)
  const chunkedDestinations = annotationDestinations(chunked)
  check(
    'chunked Book Contents and cross-Part links resolve to the same pages as one print',
    same(chunkedDestinations, singleDestinations) && !singleDestinations.includes(-1) && !chunkedDestinations.includes(-1),
  )
  const singleStructure = structureFacts(single)
  const chunkedStructure = structureFacts(chunked)
  check(
    'chunked Book structure tree matches one print',
    chunkedStructure.elements === singleStructure.elements &&
      chunkedStructure.annotationParents === singleStructure.annotationParents &&
      singleStructure.pageElements.every(
        (count, index) => count === null || count === 0 || chunkedStructure.pageElements[index] === count,
      ) &&
      chunkedStructure.missingPageParents.length === 0,
    `single ${JSON.stringify(singleStructure)}, chunked ${JSON.stringify(chunkedStructure)}`,
  )
}

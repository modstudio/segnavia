import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import type { DocumentInput } from '@segnavia/format'
import type { Renderer } from '@segnavia/render'
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, type PDFObject } from 'pdf-lib'
import { annotationDestinations, pdfOutlineItems, pdfPageLabels } from './book-pdf-readback.ts'

type Check = (what: string, ok: boolean, detail?: string) => void

function fixture(): DocumentInput {
  const prose = (part: number) => `Part ${String(part)} text continues through the lesson. `.repeat(part * 220)
  const parts = [1, 2, 3].map((part) => ({
    type: 'part' as const,
    name: 'part',
    title: `Part ${String(part)}`,
    opens: 'recto' as const,
    html: `<h1>Part ${String(part)}</h1>`,
    children: [
      {
        type: 'section' as const,
        title: `Chapter ${String(part)}`,
        children: [
          {
            type: 'flow' as const,
            html:
              (part === 1 ? '<p>See the last topic on page <a href="#last-topic" data-ref="page"></a>.</p>' : '') +
              `<h2${part === 3 ? ' id="last-topic"' : ''}>Topic ${String(part)}</h2><p>${prose(part)}</p>`,
          },
        ],
      },
    ],
  }))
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
          { type: 'section', title: 'Title', children: [{ type: 'flow', html: '<h1>Chunk equivalence</h1>' }] },
          { type: 'contents', title: 'Contents' },
        ],
      },
      { type: 'division', name: 'body', children: parts },
    ],
  }
}

function pageText(file: string): string[] {
  return execFileSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8' })
    .split('\f')
    .slice(0, -1)
    .map((text) => text.replace(/\s+/g, ' ').trim())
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

  check('chunked Book page count matches one print', chunked.getPageCount() === single.getPageCount())
  check('chunked Book page labels match one print', same(pdfPageLabels(chunked), pdfPageLabels(single)))
  check('chunked Book outline titles, depths and pages match one print', same(pdfOutlineItems(chunked), pdfOutlineItems(single)))
  check('chunked Book automatic blank pages match one print', singleBlanks.length > 0 && same(chunkedBlanks, singleBlanks))
  check('chunked Book embedded font families match one print', same(fontFamilies(chunked), fontFamilies(single)))
  check(
    'chunked Book Contents and cross-Part reference numbers match one print',
    same(chunkedText, singleText) && chunkedText.join(' ').includes('See the last topic on page'),
    firstTextDifference(singleText, chunkedText),
  )
  check(
    'chunked Book cross-Part links resolve to the same pages as one print',
    same(annotationDestinations(chunked), annotationDestinations(single)) && !annotationDestinations(chunked).includes(-1),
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

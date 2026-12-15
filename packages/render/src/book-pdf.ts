import {
  type AsOfDay,
  type Book,
  type BookNumberingDivision,
  bookPageGeometries,
  bookPageName,
  bookParents,
  bookVariableDocumentFacts,
  physicalMargins,
  pressBoxes,
  resolveDirection,
  sheetMm,
  usesPressLayout,
} from '@segnavia/format'
import type { PreparedSlots } from '@segnavia/html'
import {
  type BookDocument,
  type BookSectionInfo,
  bookDocument,
  bookOutlineSource,
  bookPrintPart,
  PAGE_REFERENCE_ATTRIBUTE,
  PAGE_REFERENCE_VALUE,
  planBookPages,
} from '@segnavia/html'
import { type BookDestination, namedDestinations, rewriteBookLinks } from './book-destinations.ts'
import { continuousMarginVariableValues, marginFactsFor, marginVariablePagesFor } from './book-margin-facts.ts'
import { marginCss, marginDocument } from './book-margins.ts'
import { joinBookPdf } from './book-pdf-join.ts'
import type { BookPdfAdapter, PrintedPart } from './book-pdf-types.ts'
import { bookPartsPrintStatus, finalNumbers, frontPrintStatus, pageReferencePrintStatus } from './book-print-status.ts'
import { writeDocumentStructure } from './book-structure.ts'
import { bookWatermarkPageFacts } from './book-watermark.ts'
import { continuousContentSetPoints } from './continuous-variable-set-points.ts'
import { RenderRefusedError } from './errors.ts'
import type { OverflowEntry } from './options.ts'
import { type OutputDate, outputDate } from './output-date.ts'
import type { PrintResult } from './overflow.ts'
import { addPressBoxes } from './page-paper.ts'
import { loadPdf } from './pdf-load.ts'
import { setPdfPageSize } from './pdf-page-size.ts'
import type { ParsedBookPdfOptions } from './renderer.ts'
import { slotsForDocument } from './slot-document.ts'
import { bookSlotFrames, fillBookForDay } from './slot-fill.ts'

export { marginFactsFor, marginVariablePagesFor } from './book-margin-facts.ts'

async function inspect(output: PrintResult<true> & { destinations?: Map<string, BookDestination> }): Promise<PrintedPart> {
  const document = await loadPdf(output.bytes)
  return {
    bytes: output.bytes,
    overflow: output.overflow,
    pages: document.getPageCount(),
    destinations: output.destinations ?? namedDestinations(document),
    ...(output.fontFamily ? { fontFamily: output.fontFamily } : {}),
    ...(output.fontFaceCss ? { fontFaceCss: output.fontFaceCss } : {}),
  }
}

function hashTargets(document: BookDocument): string[] {
  const hidden = /<div class="segnavia-targets"[^>]*>([\s\S]*?)<\/div>/.exec(document.html)?.[1] ?? ''
  return [...new Set([...hidden.matchAll(/href="#([^"]+)"/g)].map((match) => match[1] as string))]
}

const pageReferencePattern = new RegExp(`<a\\b[^>]*\\b${PAGE_REFERENCE_ATTRIBUTE}="${PAGE_REFERENCE_VALUE}"`)
const hasPageReferences = (document: BookDocument) => pageReferencePattern.test(document.html)

function numberSource(book: Book, destinations: Map<string, BookDestination>, division: BookNumberingDivision) {
  return {
    destinations,
    system: book.numbering[division],
    printed: book.numbering.printed[division],
    division,
  }
}

function requireTargets(part: PrintedPart, expected: string[]): void {
  const missing = expected.filter((id) => !part.destinations.has(id))
  if (missing.length > 0) {
    throw new RenderRefusedError(
      `Chromium wrote ${expected.length - missing.length} of ${expected.length} named destinations for hidden targets; missing ${missing.join(', ')}.`,
    )
  }
}

const sectionsFor = (sections: BookSectionInfo[], part: 'front' | 'body') =>
  sections.filter((section) => bookPrintPart(section.division) === part)
const openingSectionsFor = (sections: BookSectionInfo[], part: 'front' | 'body') =>
  sectionsFor(sections, part).filter((section) => section.opens !== 'continue')

function planBlanks(sections: BookSectionInfo[], destinations: Map<string, BookDestination>) {
  const ids: string[] = []
  const predicted = new Map<string, number>()
  let blanks = 0
  for (const section of openingSectionsFor(sections, 'body')) {
    const original = destinations.get(section.id)?.page
    if (original === undefined) throw new RenderRefusedError(`The first body print has no destination for ${section.id}.`)
    let page = original + blanks
    if (page % 2 === 0) {
      ids.push(section.id)
      blanks += 1
      page += 1
    }
    predicted.set(section.id, page)
  }
  return { ids, predicted }
}

function verifyStarts(
  label: string,
  sections: BookSectionInfo[],
  expected: Map<string, number>,
  actual: Map<string, BookDestination>,
): void {
  for (const section of sections) {
    const predicted = expected.get(section.id)
    const found = actual.get(section.id)?.page
    if (predicted !== found) {
      throw new RenderRefusedError(`${section.id} was predicted to start on ${label} page ${predicted}, but started on page ${found}.`)
    }
  }
}

async function appendBlank(part: PrintedPart): Promise<PrintedPart> {
  if (!part.bytes) return part
  const document = await loadPdf(part.bytes)
  const last = document.getPage(document.getPageCount() - 1)
  document.addPage([last.getWidth(), last.getHeight()])
  return { ...part, bytes: await document.save(), pages: part.pages + 1 }
}

async function printBody(book: Book, slots: PreparedSlots, options: ParsedBookPdfOptions, adapter: BookPdfAdapter) {
  const firstDocument = bookDocument(book, { part: 'body', targets: true })
  if (firstDocument.issues.length > 0) throw new RenderRefusedError(`The book cannot be printed: ${firstDocument.issues.join('; ')}.`)
  let document = firstDocument
  let part = await inspect(await adapter.print(firstDocument.html, book, slots, options, 'body'))
  requireTargets(part, hashTargets(firstDocument))
  const plan = book.rectoOpenings
    ? planBlanks(firstDocument.sections, part.destinations)
    : { ids: [], predicted: new Map<string, number>() }
  if (book.rectoOpenings) {
    const finalDocument = bookDocument(book, { part: 'body', targets: true, blankBefore: plan.ids })
    document = finalDocument
    part = await inspect(await adapter.print(finalDocument.html, book, slots, options, 'body'))
    requireTargets(part, hashTargets(finalDocument))
    verifyStarts('body', openingSectionsFor(firstDocument.sections, 'body'), plan.predicted, part.destinations)
  }
  return { document, part, blankBefore: plan.ids, predicted: plan.predicted }
}

async function convergeBody(
  book: Book,
  slots: PreparedSlots,
  source: Awaited<ReturnType<typeof printBody>>,
  front: PrintedPart,
  options: ParsedBookPdfOptions,
  adapter: BookPdfAdapter,
) {
  const ids = source.document.pageReferenceTargets
  if (ids.length === 0) return { part: source.part, document: source.document }
  let part = source.part
  let finalDocument = source.document
  let expected = finalNumbers(ids, [numberSource(book, front.destinations, 'frontMatter'), numberSource(book, part.destinations, 'body')])
  for (let reprints = 1; reprints <= 3; reprints += 1) {
    const document = bookDocument(book, {
      part: 'body',
      targets: true,
      crossLinks: true,
      blankBefore: source.blankBefore,
      pageNumbers: expected,
    })
    const printed = await inspect(await adapter.print(document.html, book, slots, options, 'body'))
    requireTargets(printed, hashTargets(document))
    const actual = finalNumbers(ids, [
      numberSource(book, front.destinations, 'frontMatter'),
      numberSource(book, printed.destinations, 'body'),
    ])
    part = printed
    finalDocument = document
    const status = pageReferencePrintStatus(expected, actual, reprints)
    if (status.status === 'stable') {
      if (book.rectoOpenings)
        verifyStarts('body', openingSectionsFor(source.document.sections, 'body'), source.predicted, part.destinations)
      return { part, document }
    }
    if (status.status === 'refused') throw new RenderRefusedError(status.message)
    expected = actual
  }
  return { part, document: finalDocument }
}

async function printFront(
  book: Book,
  slots: PreparedSlots,
  source: BookDocument,
  body: PrintedPart,
  options: ParsedBookPdfOptions,
  adapter: BookPdfAdapter,
) {
  const sections = sectionsFor(source.sections, 'front')
  const headingIds = new Set(source.headings.map((heading) => heading.id))
  const pageReferences = new Set(source.pageReferenceTargets)
  const numberIds = [...new Set([...headingIds, ...source.pageReferenceTargets])]
  if (sections.length === 0) {
    const part = { pages: 0, destinations: new Map() } as PrintedPart
    const numbers = finalNumbers(numberIds, [numberSource(book, body.destinations, 'body')], headingIds, pageReferences)
    return { part, trailingBlank: false, numbers, document: bookDocument(book, { part: 'front', targets: true }) }
  }
  const ids: string[] = []
  const prints: PrintedPart[] = []
  let numbers: Record<string, string> | undefined
  let final: PrintedPart | undefined
  let finalDocument: BookDocument | undefined
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const document = bookDocument(book, { part: 'front', targets: true, crossLinks: true, pageNumbers: numbers })
    const printed = await inspect(await adapter.print(document.html, book, slots, options, 'front'))
    if (ids.length === 0) ids.push(...hashTargets(document))
    requireTargets(printed, ids)
    prints.push(printed)
    const status = frontPrintStatus(
      prints.map((part) => part.destinations),
      ids,
      sections,
    )
    if (status.status === 'stable') {
      final = printed
      finalDocument = document
      break
    }
    if (status.status === 'refused') throw new RenderRefusedError(status.message)
    numbers = finalNumbers(
      numberIds,
      [numberSource(book, printed.destinations, 'frontMatter'), numberSource(book, body.destinations, 'body')],
      headingIds,
      pageReferences,
    )
  }
  if (!final || !finalDocument) throw new RenderRefusedError('The front print did not converge after three prints.')
  const trailingBlank = book.rectoOpenings && final.pages % 2 === 1
  numbers = finalNumbers(
    numberIds,
    [numberSource(book, final.destinations, 'frontMatter'), numberSource(book, body.destinations, 'body')],
    headingIds,
    pageReferences,
  )
  return { part: trailingBlank ? await appendBlank(final) : final, trailingBlank, numbers, document: finalDocument }
}

async function convergeBookParts(
  book: Book,
  frontSlots: PreparedSlots,
  bodySlots: PreparedSlots,
  body: Awaited<ReturnType<typeof printBody>>,
  options: ParsedBookPdfOptions,
  adapter: BookPdfAdapter,
) {
  if (!hasPageReferences(body.document)) {
    return { front: await printFront(book, frontSlots, body.document, body.part, options, adapter), body }
  }
  const headingIds = new Set(body.document.headings.map((heading) => heading.id))
  const pageReferences = new Set(body.document.pageReferenceTargets)
  const numberIds = [...new Set([...headingIds, ...pageReferences])]
  for (let alternations = 1; alternations <= 3; alternations += 1) {
    const front = await printFront(book, frontSlots, body.document, body.part, options, adapter)
    const convergedBody = await convergeBody(book, bodySlots, body, front.part, options, adapter)
    body = { ...body, ...convergedBody }
    const actual = finalNumbers(
      numberIds,
      [numberSource(book, front.part.destinations, 'frontMatter'), numberSource(book, body.part.destinations, 'body')],
      headingIds,
      pageReferences,
    )
    const status = bookPartsPrintStatus(front.numbers, actual, alternations)
    if (status.status === 'stable') return { front, body }
    if (status.status === 'refused') throw new RenderRefusedError(status.message)
  }
  throw new RenderRefusedError('The front and body page references did not converge after three alternations.')
}

async function renderPaginatedBookPdf(
  book: Book,
  slots: PreparedSlots,
  options: ParsedBookPdfOptions,
  adapter: BookPdfAdapter,
  date?: OutputDate,
): Promise<Uint8Array> {
  if (!book.page) throw new RenderRefusedError('Printing a paginated book needs page; set page before calling bookPdf.')
  const printed = await inspect(await adapter.print('', book, slots, options, 'body'))
  if (!printed.bytes) throw new RenderRefusedError('The paginated book print produced no bytes.')
  adapter.progress?.report('set', 1, 1)
  const document = await loadPdf(printed.bytes)
  rewriteBookLinks(document, 0, new Map(), printed.destinations)
  const built = bookDocument(book)
  if (built.issues.length > 0) throw new RenderRefusedError(`The book cannot be printed: ${built.issues.join('; ')}.`)
  writeDocumentStructure(document, { metadata: book, source: bookOutlineSource(book, built), destinations: printed.destinations }, date)
  const joined = await document.save()
  const watermarked = adapter.watermark ? await adapter.watermark(joined, bookWatermarkPageFacts(book, [printed])) : joined
  const output = await adapter.finish(watermarked, options)
  options.overflow?.report?.({ entries: printed.overflow ? [printed.overflow] : [] })
  return output
}

export async function renderBookPdf(
  input: Book,
  options: ParsedBookPdfOptions,
  adapter: BookPdfAdapter,
  day: AsOfDay,
): Promise<Uint8Array> {
  const { value: book, slots } = await fillBookForDay(input, day, options.slots)
  const date = outputDate([day])
  const frames = bookSlotFrames(book)
  if (book.mode === 'paginated') return renderPaginatedBookPdf(book, slotsForDocument(slots, [frames.all]), options, adapter, date)
  if (!book.page) throw new RenderRefusedError('Printing a continuous book needs page; set page before calling bookPdf.')
  const bodySlots = slotsForDocument(slots, [frames.body])
  const frontSlots = slotsForDocument(slots, [frames.front])
  const setTotal = sectionsFor(bookDocument(book).sections, 'front').length > 0 ? 2 : 1
  const printedBody = await printBody(book, bodySlots, options, adapter)
  const bodyNeedsConvergence = hasPageReferences(printedBody.document)
  if (!bodyNeedsConvergence) adapter.progress?.report('set', 1, setTotal)
  const converged = await convergeBookParts(book, frontSlots, bodySlots, printedBody, options, adapter)
  const printedFront = converged.front
  const finalBody = converged.body
  const front = printedFront.part
  if (bodyNeedsConvergence) adapter.progress?.report('set', 1, setTotal)
  if (setTotal === 2) adapter.progress?.report('set', 2, setTotal)
  const bodyBlankPages = new Set(finalBody.blankBefore.map((id) => (finalBody.part.destinations.get(id)?.page ?? 1) - 1))
  const frontBlankPages = new Set<number>(printedFront.trailingBlank ? [front.pages] : [])
  const frontSections = sectionsFor(printedFront.document.sections, 'front')
  const bodySections = sectionsFor(finalBody.document.sections, 'body')
  const frontSetPoints = await continuousContentSetPoints(printedFront.document, front, book.variables, adapter.textBaselines)
  const bodySetPoints = await continuousContentSetPoints(finalBody.document, finalBody.part, book.variables, adapter.textBaselines)
  const frontVariablePages = marginVariablePagesFor(frontSections, front.destinations, front.pages, frontBlankPages)
  const bodyVariablePages = marginVariablePagesFor(bodySections, finalBody.part.destinations, finalBody.part.pages, bodyBlankPages)
  if (printedFront.trailingBlank && bodyVariablePages[0])
    frontVariablePages[frontVariablePages.length - 1] = { ...bodyVariablePages[0], blank: true }
  const documentPages = [...frontVariablePages, ...bodyVariablePages]
  const contentValues = continuousMarginVariableValues(documentPages, book.variables, [
    ...frontSetPoints,
    ...bodySetPoints.map((point) => ({ ...point, page: point.page + front.pages })),
  ])
  const documentFacts = bookVariableDocumentFacts(book)
  const marginFacts = [
    ...marginFactsFor(
      frontSections,
      front.destinations,
      front.pages,
      frontBlankPages,
      { system: book.numbering.frontMatter, printed: book.numbering.printed.frontMatter },
      book.variables,
      {
        pages: documentPages,
        offset: 0,
        system: book.numbering.body,
      },
      documentFacts,
      book.parentRules,
      contentValues.slice(0, front.pages),
    ),
    ...marginFactsFor(
      bodySections,
      finalBody.part.destinations,
      finalBody.part.pages,
      bodyBlankPages,
      { system: book.numbering.body, printed: book.numbering.printed.body },
      book.variables,
      {
        pages: documentPages,
        offset: front.pages,
        system: book.numbering.body,
      },
      documentFacts,
      book.parentRules,
      contentValues.slice(front.pages),
    ),
  ]
  const direction = resolveDirection(book.dir, book.lang, book.title)
  const plan = planBookPages(marginFacts, direction)
  const parents = bookParents(book.page.margin, book.parentPages)
  const margin = await adapter.print(
    marginDocument(book, plan, parents),
    book,
    slotsForDocument(slots, []),
    options,
    'margin',
    marginCss(book, plan, parents),
  )
  const joined = await joinBookPdf(book, bookDocument(book), front, finalBody.part, margin.bytes, date)
  const watermarked = adapter.watermark ? await adapter.watermark(joined, bookWatermarkPageFacts(book, [front, finalBody.part])) : joined
  const output = await finishBookPdf(book, watermarked, options, adapter)
  options.overflow?.report?.({
    entries: [front.overflow, finalBody.part.overflow, margin.overflow].filter((entry): entry is OverflowEntry => entry !== undefined),
  })
  return output
}

async function finishBookPdf(book: Book, bytes: Uint8Array, options: ParsedBookPdfOptions, adapter: BookPdfAdapter): Promise<Uint8Array> {
  if (!book.page) throw new RenderRefusedError('Printing a book needs page; set page before calling bookPdf.')
  const trim = sheetMm(book.page)
  if (!book.print || !usesPressLayout(book.print)) return adapter.finish(await setPdfPageSize(bytes, trim), options)
  const boxes = pressBoxes(trim, book.print)
  const sized = await setPdfPageSize(bytes, boxes.bleedBox)
  return adapter.finish(await addPressBoxes(sized, boxes, book.print.markColor), options)
}

export function bookPageCss(book: Book, marginLayer = false): string {
  if (!book.page) return ''
  const trim = sheetMm(book.page)
  const bleed = book.print && usesPressLayout(book.print) ? book.print.bleed : 0
  const size = book.print && usesPressLayout(book.print) ? pressBoxes(trim, book.print).bleedBox : trim
  if (marginLayer && book.mode === 'paginated') {
    return bookPageGeometries(book)
      .map((geometry, index) => {
        const source = book.print && usesPressLayout(book.print) ? pressBoxes(geometry.paper, book.print).bleedBox : geometry.paper
        return `@page ${bookPageName(index)}{size:${source.width}mm ${source.height}mm;margin:${bleed}mm}`
      })
      .join('')
  }
  if (marginLayer) return `@page{size:${size.width}mm ${size.height}mm;margin:${bleed}mm}`
  const edge = book.page.margin
  const right = physicalMargins(edge, 'ltr', 'recto')
  const left = physicalMargins(edge, 'ltr', 'verso')
  return `@page{size:${size.width}mm ${size.height}mm;margin-top:${right.top + bleed}mm;margin-bottom:${right.bottom + bleed}mm}@page :right{margin-left:${right.left + bleed}mm;margin-right:${right.right + bleed}mm}@page :left{margin-left:${left.left + bleed}mm;margin-right:${left.right + bleed}mm}`
}

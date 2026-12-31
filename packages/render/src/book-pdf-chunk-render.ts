import type { Book, Plan } from '@segnavia/format'
import { namedDestinations } from './book-destinations.ts'
import { writePaginatedBookStructure } from './book-paginated-structure.ts'
import { type BookPdfChunk, offsetChunkDestinations } from './book-pdf-chunks.ts'
import { planPageSizeRemedy, planPapers } from './book-plan-paper.ts'
import { writePlanFolios } from './book-structure.ts'
import type { OutputDate } from './output-date.ts'
import type { PrintResult } from './overflow.ts'
import { createPdf, loadPdf } from './pdf-load.ts'
import { setDocumentPageSizes } from './pdf-page-size.ts'
import { copyPdfParts } from './pdf-structure-merge.ts'

export interface PrintedChunk {
  chunk: BookPdfChunk
  printed: PrintResult<true>
}

export interface PrintedChunks {
  plan: Plan
  chunks: readonly PrintedChunk[]
}

/**
 * Combines the chunks' overflow into the report one print of the whole book gives: what stands before the papers,
 * every chunk's papers, then what stands after them. Each chunk's print measures what is outside the papers again.
 */
export function chunkedOverflow(chunks: readonly PrintedChunk[]): PrintResult<true>['overflow'] {
  const reports = chunks.map(({ printed }) => printed.overflow)
  const [first] = chunks
  if (!first) throw new Error('A chunked Book needs at least one printed chunk.')
  const papers = chunks.flatMap(({ printed }) => printed.overflow.elements.slice(printed.paperElements?.start, printed.paperElements?.end))
  const { overflow, paperElements } = first.printed
  const before = overflow.elements.slice(0, paperElements?.start ?? 0)
  const after = paperElements ? overflow.elements.slice(paperElements.end) : []
  return {
    ...overflow,
    extent: Math.max(...reports.map((report) => report.extent)),
    clippedStart: Math.max(...reports.map((report) => report.clippedStart)),
    clippedEnd: Math.max(...reports.map((report) => report.clippedEnd)),
    elements: [...before, ...papers, ...after].slice(0, 20),
  }
}

/** Joins the chunks into one book PDF, loading each chunk once and saving once. */
export async function joinBookChunks(book: Book, { plan, chunks }: PrintedChunks, date?: OutputDate): Promise<Uint8Array> {
  const papers = planPapers(book, plan)
  const parts = await Promise.all(
    chunks.map(async ({ chunk, printed }) => {
      const document = await loadPdf(printed.bytes)
      const offset = chunk.first - 1
      setDocumentPageSizes(document, papers.slice(offset, chunk.last), (index) => planPageSizeRemedy(plan, index + offset))
      return { name: `The ${chunk.name} chunk`, first: chunk.first, document, destinations: namedDestinations(document) }
    }),
  )
  const destinations = offsetChunkDestinations(parts)
  const output = await createPdf()
  await copyPdfParts(output, parts)
  writePlanFolios(output, plan.folios)
  writePaginatedBookStructure(output, book, destinations, date)
  return output.save()
}

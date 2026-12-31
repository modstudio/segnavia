import type { Book } from '@segnavia/format'
import { bookDocument, bookOutlineSource } from '@segnavia/html'
import type { PDFDocument } from 'pdf-lib'
import { type BookDestination, rewriteBookLinks } from './book-destinations.ts'
import type { BookPdfAdapter } from './book-pdf-types.ts'
import { writeDocumentStructure } from './book-structure.ts'
import { RenderRefusedError } from './errors.ts'
import type { OverflowEntry } from './options.ts'
import type { OutputDate } from './output-date.ts'

/** Resolves a printed paginated book's links and writes its metadata and outline; the caller saves the document. */
export function writePaginatedBookStructure(
  document: PDFDocument,
  book: Book,
  destinations: Map<string, BookDestination>,
  date?: OutputDate,
): void {
  rewriteBookLinks(document, 0, new Map(), destinations)
  const built = bookDocument(book)
  if (built.issues.length > 0) throw new RenderRefusedError(`The book cannot be printed: ${built.issues.join('; ')}.`)
  writeDocumentStructure(document, { metadata: book, source: bookOutlineSource(book, built), destinations }, date)
}

/** Assembles a printed paginated book, finishes its PDF and reports its overflow, whether it printed at once or in chunks. */
export async function completePaginatedPrint(
  adapter: Pick<BookPdfAdapter, 'finish' | 'progress'>,
  options: Parameters<BookPdfAdapter['finish']>[1],
  overflow: OverflowEntry | undefined,
  assemble: () => Promise<Uint8Array>,
): Promise<Uint8Array> {
  adapter.progress?.report('set', 1, 1)
  const output = await adapter.finish(await assemble(), options)
  options.overflow?.report?.({ entries: overflow ? [overflow] : [] })
  return output
}

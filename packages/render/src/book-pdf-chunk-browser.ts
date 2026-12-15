import { type AsOfDay, type Book, type FontFailure, usesPressLayout } from '@segnavia/format'
import type { LoadedLayoutScript } from '@segnavia/frame/layout'
import { bookDocument, type PreparedSlots } from '@segnavia/html'
import { renderBookPdf } from './book-pdf.ts'
import { printBookChunks } from './book-pdf-chunk-render.ts'
import { type BookPdfChunk, bookPdfChunks } from './book-pdf-chunks.ts'
import type { BookPlanTarget, ComposedBookPlan } from './book-plan-tab.ts'
import type { BrowserBookDependencies } from './book-render.ts'
import { RenderRefusedError } from './errors.ts'
import type { PrintResult } from './overflow.ts'
import { resolveRenderLayoutScripts } from './render-layout-scripts.ts'
import type { BookPlanOptions, ParsedBookPdfOptions } from './renderer.ts'
import { slotsForDocument } from './slot-document.ts'
import { bookSlotFrames, fillBookForDay } from './slot-fill.ts'

export type ChunkBookPrintOptions = ParsedBookPdfOptions & {
  chunk?: BookPdfChunk
  pageTargets?: Readonly<Record<string, BookPlanTarget>>
  flowPixelPhases?: Readonly<Record<string, number>>
}

interface ChunkBrowserServices {
  plan(
    book: Book,
    options: BookPlanOptions & { fontFailures?: FontFailure[] },
    fontCss: string,
    withTab: NonNullable<BrowserBookDependencies['withTab']>,
    day: AsOfDay,
    progress: BrowserBookDependencies['progress'],
  ): Promise<ComposedBookPlan>
  print(
    book: Book,
    slots: PreparedSlots,
    options: ChunkBookPrintOptions,
    layouts: readonly LoadedLayoutScript[],
  ): Promise<PrintResult<true>>
}

interface ChunkBrowserInput {
  book: Book
  options: ParsedBookPdfOptions
  fontCss: string
  dependencies: BrowserBookDependencies
  day: AsOfDay
  services: ChunkBrowserServices
}

export function refuseUnsupportedChunks(book: Book, options: ParsedBookPdfOptions): void {
  if (options.chunks === undefined) return
  if (book.mode !== 'paginated')
    throw new RenderRefusedError(
      'bookPdf options.chunks needs a paginated book; set mode to paginated or remove chunks to clear this refusal',
    )
  if (options.watermark !== undefined)
    throw new RenderRefusedError('bookPdf options.chunks does not take a watermark; remove watermark or chunks to clear this refusal')
  if (book.print && usesPressLayout(book.print))
    throw new RenderRefusedError('bookPdf options.chunks does not take a press layout; remove book.print or chunks to clear this refusal')
}

export async function renderChunkedBrowserBookPdf(input: ChunkBrowserInput): Promise<Uint8Array> {
  const { book, options, fontCss, dependencies, day, services } = input
  const withTab = dependencies.withTab
  if (!withTab)
    throw new RenderRefusedError('bookPdf options.chunks needs browser tab support; open a browser renderer to clear this refusal')
  const { value: chunkBook, slots } = await fillBookForDay(book, day, undefined)
  const planned = await services.plan(chunkBook, options, fontCss, withTab, day, dependencies.progress)
  const plan = planned.plan
  const chunks = bookPdfChunks(chunkBook, plan)
  const layouts = await resolveRenderLayoutScripts(bookDocument(chunkBook).html)
  const printed = await printBookChunks(plan, chunks, (chunk) =>
    services.print(
      chunkBook,
      slotsForDocument(slots, [bookSlotFrames(chunkBook).all]),
      { ...options, plan, chunk, pageTargets: planned.targets, flowPixelPhases: planned.flowPixelPhases },
      layouts,
    ),
  )
  return renderBookPdf(
    chunkBook,
    { ...options, chunks: undefined, plan },
    {
      print: async () => printed,
      finish: (pdf, finishOptions) => dependencies.finish(pdf, finishOptions),
      ...(dependencies.progress ? { progress: dependencies.progress } : {}),
    },
    day,
  )
}

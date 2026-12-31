import { type AsOfDay, type Book, PX_PER_MM, resolveLimits, usesPressLayout } from '@segnavia/format'
import { bookDocument } from '@segnavia/html'
import type { Page as Tab } from 'playwright-core'
import { completePaginatedPrint } from './book-paginated-structure.ts'
import { chunkedOverflow, joinBookChunks, type PrintedChunk, type PrintedChunks } from './book-pdf-chunk-render.ts'
import { bookPdfChunks, chunkPapers } from './book-pdf-chunks.ts'
import { printBookPartWithPlacedPdf } from './book-placed-pdf.ts'
import { composedPlanFromTab } from './book-plan-tab.ts'
import type { BrowserBookDependencies } from './book-render.ts'
import { paginatedBookSize } from './book-render-support.ts'
import { awaitBookComposition, BOOK_PRINT_OPTIONS, paginatedPrintSetup } from './book-tab-setup.ts'
import { RenderRefusedError } from './errors.ts'
import { outputDate } from './output-date.ts'
import { resolveRenderLayoutScripts } from './render-layout-scripts.ts'
import type { ParsedBookPdfOptions } from './renderer.ts'
import { slotsForDocument } from './slot-document.ts'
import { bookSlotFrames, fillBookForDay } from './slot-fill.ts'

interface ChunkBrowserInput {
  book: Book
  options: ParsedBookPdfOptions
  fontCss: string
  dependencies: BrowserBookDependencies
  day: AsOfDay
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

/** Takes the composed papers and the hidden links that name their targets out of the page, and drops the unprinted galley. */
async function holdComposedPapers(tab: Tab) {
  const held = await tab.evaluateHandle(() => {
    for (const galley of document.querySelectorAll('[data-segnavia-galley-source]')) galley.remove()
    const pages = document.querySelector('[data-segnavia-pages]')
    const papers: (Element | null)[] = [...(pages?.children ?? [])]
    pages?.replaceChildren()
    const targets = document.querySelector('.segnavia-targets')
    const links = [...(targets?.children ?? [])]
    targets?.replaceChildren()
    return { pages, papers, targets, links }
  })
  // The composition's garbage otherwise stands beside the first print and sets the render's peak memory.
  const session = await tab.context().newCDPSession(tab)
  await session.send('HeapProfiler.collectGarbage')
  await session.detach()
  return held
}

/** Makes the given held papers the page's only papers and lets go of them, so the next chunk frees them. */
async function showHeldPapers(held: Awaited<ReturnType<typeof holdComposedPapers>>, range: { start: number; end: number }): Promise<void> {
  await held.evaluate((composed, { start, end }) => {
    const { pages, papers, targets } = composed
    if (!pages) return
    pages.replaceChildren(...papers.slice(start, end).filter((paper) => paper !== null))
    papers.fill(null, start, end)
    // Chromium names a destination only for a link's target, so each link prints with the first chunk that holds its target.
    const ready = new Set(composed.links.filter((link) => document.getElementById(link.getAttribute('href')?.slice(1) ?? '')))
    targets?.replaceChildren(...ready)
    composed.links = composed.links.filter((link) => !ready.has(link))
    // The composer sized both elements for the whole book; Chromium prints blank pages for height no paper fills.
    const height = `${String(pages.getBoundingClientRect().height)}px`
    document.documentElement.style.blockSize = height
    document.body.style.blockSize = height
  }, range)
}

async function printComposedChunks(tab: Tab, book: Book, options: ParsedBookPdfOptions): Promise<PrintedChunks> {
  const plan = options.plan ?? (await composedPlanFromTab(tab, resolveLimits(book.limits, options.limits)))
  const chunks = bookPdfChunks(book, plan)
  const pageWidth = Math.round(paginatedBookSize(book).width * PX_PER_MM)
  const held = await holdComposedPapers(tab)
  const composed = await held.evaluate(({ papers }) => papers.length)
  const papers = { composed, planned: plan.pages.length }
  const printed: PrintedChunk[] = []
  for (const chunk of chunks) {
    await showHeldPapers(held, chunkPapers(chunk, papers))
    printed.push({ chunk, printed: await printBookPartWithPlacedPdf(tab, BOOK_PRINT_OPTIONS, pageWidth, 'body', options) })
  }
  return { plan, chunks: printed }
}

/** Composes the whole book in one tab, prints each chunk's papers from it, and joins the prints once the tab has closed. */
export async function renderChunkedBrowserBookPdf(input: ChunkBrowserInput): Promise<Uint8Array> {
  const { options, dependencies, day } = input
  const withTab = dependencies.withTab
  if (!withTab)
    throw new RenderRefusedError('bookPdf options.chunks needs browser tab support; open a browser renderer to clear this refusal')
  const { value: book, slots } = await fillBookForDay(input.book, day, undefined)
  const setup = paginatedPrintSetup({
    book,
    slots: slotsForDocument(slots, [bookSlotFrames(book).all]),
    options,
    fontCss: `${input.fontCss}${dependencies.fontFaces(options)}`,
    layouts: await resolveRenderLayoutScripts(bookDocument(book).html),
    fontFailures: dependencies.fontFailures ?? [],
    progress: dependencies.progress,
    crossLinks: true,
  })
  const beforeOutput = async (tab: Tab): Promise<void> => {
    await awaitBookComposition(tab, options.preflight)
    await options.beforeOutput?.(tab)
  }
  const printed = await withTab({ ...setup, beforeOutput }, (tab) => printComposedChunks(tab, book, options))
  return completePaginatedPrint(dependencies, options, chunkedOverflow(printed.chunks), () =>
    joinBookChunks(book, printed, outputDate([day])),
  )
}

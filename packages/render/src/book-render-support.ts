import {
  type Book,
  bookPageGeometries,
  KEEP_WITH_CUSTOM_PROPERTY,
  type Limits,
  type OriginApproval,
  type PreflightEntry,
  type PreflightProfile,
  pressBoxes,
  resolveLimits,
  type Plan as SavedPlan,
  usesPressLayout,
} from '@segnavia/format'
import { PaginatedBookRefusedError } from '@segnavia/frame/book-document'
import { frameStyleSheets, StyleSheetRefusedError } from '@segnavia/frame/bridge'
import type { LoadedLayoutScript } from '@segnavia/frame/layout'
import type { ChunkBookPrintOptions } from './book-pdf-chunk-browser.ts'
import type { BookPdfChunk } from './book-pdf-chunks.ts'
import { parseBookRenderPlan } from './book-plan-parse.ts'
import type { BookPlanTarget } from './book-plan-tab.ts'
import { RenderRefusedError } from './errors.ts'
import type { ParsedBookPdfOptions } from './renderer.ts'

export function continuousBookSheets(book: Book, css: string): string[] {
  return frameStyleSheets(book.style, book.brand, css, { styleSets: book.styleSets })
}

/** Whether author markup or any author stylesheet declares a keep, which only the bridge's keep pass applies. */
export function usesKeepWith(...sources: (string | undefined)[]): boolean {
  return sources.some((source) => source?.includes(KEEP_WITH_CUSTOM_PROPERTY) === true)
}

export function continuousBookNeedsScripts(
  html: string,
  sheets: readonly string[],
  hostCss: string | undefined,
  scripts: Book['scripts'],
  marginLayer: boolean,
  layoutScripts: readonly LoadedLayoutScript[],
): boolean {
  return (!marginLayer && scripts === 'sandboxed') || layoutScripts.length > 0 || usesKeepWith(html, ...sheets, hostCss)
}

export function paginatedBookWidth(book: Book): number {
  const widths = bookPageGeometries(book).map((geometry) =>
    book.print && usesPressLayout(book.print) ? pressBoxes(geometry.paper, book.print).bleedBox.width : geometry.paper.width,
  )
  return Math.max(...widths)
}

export function selectedPlanItems<T>(items: readonly T[], chunk?: BookPdfChunk): readonly T[] {
  return chunk ? items.slice(chunk.first - 1, chunk.last) : items
}

export function selectedPlanEntries<T>(items: readonly T[], chunk?: BookPdfChunk): { item: T; index: number }[] {
  const offset = (chunk?.first ?? 1) - 1
  return selectedPlanItems(items, chunk).map((item, index) => ({ item, index: index + offset }))
}

export function chunkDocumentOptions(
  chunk?: BookPdfChunk,
  pageTargets?: Readonly<Record<string, BookPlanTarget>>,
  flowPixelPhases?: Readonly<Record<string, number>>,
): object {
  return {
    ...(chunk === undefined ? {} : { only: chunk, sliceName: chunk.name }),
    ...(pageTargets === undefined ? {} : { pageTargets }),
    ...(flowPixelPhases === undefined ? {} : { flowPixelPhases }),
  }
}

export function parsedBookPlanOptions(book: Book, options: ParsedBookPdfOptions): ParsedBookPdfOptions {
  return options.plan === undefined
    ? options
    : { ...options, plan: parseBookRenderPlan(options.plan, resolveLimits(book.limits, options.limits)) }
}

// Building a book's document can refuse its pagination or its style sheet; both reach the host as a render refusal.
export function refusedAsRender<T>(build: () => T): T {
  try {
    return build()
  } catch (error) {
    if (error instanceof PaginatedBookRefusedError || error instanceof StyleSheetRefusedError) throw new RenderRefusedError(error.message)
    throw error
  }
}

export interface BookSrcdocOptions {
  sheets?: readonly string[] | undefined
  origins?: Iterable<OriginApproval> | undefined
  limits?: Limits | undefined
  plan?: SavedPlan | undefined
  breaks?: string[] | undefined
  profile?: PreflightProfile | undefined
  preflightSeed?: PreflightEntry[] | undefined
  progress?: boolean | undefined
  progressCallback?: string | undefined
  only?: ChunkBookPrintOptions['chunk']
}

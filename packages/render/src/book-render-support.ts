import { type Book, bookPageGeometries, KEEP_WITH_CUSTOM_PROPERTY, pressBoxes, resolveLimits, usesPressLayout } from '@segnavia/format'
import { PaginatedBookRefusedError } from '@segnavia/frame/book-document'
import { frameStyleSheets, StyleSheetRefusedError } from '@segnavia/frame/bridge'
import type { LoadedLayoutScript } from '@segnavia/frame/layout'
import { parseBookRenderPlan } from './book-plan-parse.ts'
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

/** The size, in millimeters, that holds every page of a paginated book as Chromium prints it. */
export function paginatedBookSize(book: Book): { width: number; height: number } {
  const sizes = bookPageGeometries(book).map((geometry) =>
    book.print && usesPressLayout(book.print) ? pressBoxes(geometry.paper, book.print).bleedBox : geometry.paper,
  )
  return {
    width: Math.max(...sizes.map((size) => size.width)),
    height: Math.max(...sizes.map((size) => size.height)),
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

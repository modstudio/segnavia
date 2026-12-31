import { type Book, type FontFailure, PX_PER_MM } from '@segnavia/format'
import { BOOK_COMPOSED_ATTRIBUTE, BOOK_FAILURE_ATTRIBUTE, bookValueDocument as paginatedBookDocument } from '@segnavia/frame/book-document'
import { newNonce } from '@segnavia/frame/bridge'
import type { LoadedLayoutScript } from '@segnavia/frame/layout'
import type { PreparedSlots } from '@segnavia/html'
import type { Page as Tab } from 'playwright-core'
import { bookPageCss } from './book-pdf.ts'
import { paginatedBookSize, refusedAsRender } from './book-render-support.ts'
import { fontLoadSetup, type TabRunner } from './browser-tab.ts'
import { awaitComposedAttribute } from './composition-wait.ts'
import { RenderRefusedError } from './errors.ts'
import { assetSetup } from './options.ts'
import { printTagged } from './pdf-tagging.ts'
import { awaitPreflightReport } from './preflight.ts'
import { composeProgressReport, type RenderProgressReporter, renderProgressDocumentOptions } from './progress.ts'
import { renderReadiness } from './render-readiness.ts'
import type { BookPlanOptions, ParsedBookPdfOptions } from './renderer.ts'

export type TabSetup = Parameters<TabRunner>[0]

export const BOOK_PRINT_OPTIONS = {
  printBackground: true,
  tagged: printTagged({ book: true, composed: false, printedDocument: false }),
  preferCSSPageSize: true,
  margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
}

export async function awaitBookComposition(tab: Tab, preflight?: ParsedBookPdfOptions['preflight']): Promise<void> {
  await awaitComposedAttribute(tab, BOOK_COMPOSED_ATTRIBUTE, BOOK_FAILURE_ATTRIBUTE)
  await awaitPreflightReport(tab, preflight)
  const failure = await tab.evaluate((attribute) => document.documentElement.getAttribute(attribute), BOOK_FAILURE_ATTRIBUTE)
  if (failure) throw new RenderRefusedError(failure)
}

/** Builds the frame document that composes a whole paginated book. */
function paginatedSrcdoc(
  book: Book,
  options: BookPlanOptions & Pick<ParsedBookPdfOptions, 'plan' | 'preflight'>,
  sources: { fontCss: string; layouts: readonly LoadedLayoutScript[]; crossLinks?: boolean },
): string {
  return refusedAsRender(() =>
    paginatedBookDocument(book, {
      nonce: newNonce(),
      fontCss: `${sources.fontCss}${bookPageCss(book, true)}`,
      css: options.css,
      printBackground: true,
      layoutScripts: sources.layouts,
      limits: options.limits,
      plan: options.plan,
      breaks: options.breaks ?? options.plan?.breaks,
      profile: options.preflight?.profile,
      preflightSeed: options.preflight?.seed,
      crossLinks: sources.crossLinks === true,
      ...renderProgressDocumentOptions(options.progress),
    }),
  )
}

function paginatedBookTabSetup(
  book: Book,
  html: string,
  slots: PreparedSlots,
  options: Parameters<typeof assetSetup>[0] & { boundMs?: number | undefined },
  progress?: RenderProgressReporter,
): TabSetup {
  if (!book.page) throw new RenderRefusedError('Printing a book needs page; set page before calling bookPdf.')
  const size = paginatedBookSize(book)
  const progressReport = progress ? composeProgressReport(progress) : undefined
  return {
    viewport: { width: Math.round(size.width * PX_PER_MM), height: Math.round(size.height * PX_PER_MM) },
    scripts: true,
    html,
    slots,
    readiness: renderReadiness('refuse', false),
    ...(options.boundMs === undefined ? {} : { boundMs: options.boundMs }),
    ...assetSetup(options),
    ...(progressReport ? { progressReport } : {}),
  }
}

export interface PaginatedPrint {
  book: Book
  slots: PreparedSlots
  options: BookPlanOptions & Pick<ParsedBookPdfOptions, 'plan' | 'preflight'>
  fontCss: string
  layouts: readonly LoadedLayoutScript[]
  fontFailures: FontFailure[]
  progress: RenderProgressReporter | undefined
  /** Writes page references as links that resolve against the whole book, for a tab that prints part of it at a time. */
  crossLinks?: boolean
}

/** Sets up the tab that composes a paginated book, whether it saves the plan, prints the pages at once or prints them in chunks. */
export function paginatedPrintSetup(print: PaginatedPrint): TabSetup {
  return {
    ...paginatedBookTabSetup(print.book, paginatedSrcdoc(print.book, print.options, print), print.slots, print.options, print.progress),
    ...fontLoadSetup(print.fontFailures, print.options.fontLoad?.report),
  }
}

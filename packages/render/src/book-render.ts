import {
  type AsOfDay,
  type Book,
  type FontFailure,
  PX_PER_MM,
  pressBoxes,
  resolveDirection,
  resolveLimits,
  type Plan as SavedPlan,
  sheetMm,
  usesPressLayout,
} from '@segnavia/format'
import { frameDocument, newNonce } from '@segnavia/frame/bridge'
import type { LoadedLayoutScript } from '@segnavia/frame/layout'
import { applyLanguageStyles, bookDocument, type PreparedSlots } from '@segnavia/html'
import type { Page as Tab } from 'playwright-core'
import { bookPageCss, renderBookPdf } from './book-pdf.ts'
import { refuseUnsupportedChunks, renderChunkedBrowserBookPdf } from './book-pdf-chunk-browser.ts'
import { browserBookPlan } from './book-plan-browser.ts'
import { planPageSizeRemedy, planPapers } from './book-plan-paper.ts'
import { composedPlanFromTab } from './book-plan-tab.ts'
import {
  continuousBookNeedsScripts,
  continuousBookSheets,
  paginatedBookSize,
  parsedBookPlanOptions,
  refusedAsRender,
} from './book-render-support.ts'
import { writePlanFolios } from './book-structure.ts'
import { awaitBookComposition, BOOK_PRINT_OPTIONS, paginatedPrintSetup, type TabSetup } from './book-tab-setup.ts'
import { fontLoadSetup, type TabRunner } from './browser-tab.ts'
import { RenderRefusedError } from './errors.ts'
import { assetSetup, type RenderOptions } from './options.ts'
import type { BookOverflowPart, PrintResult } from './overflow.ts'
import { addPressBoxesByPage } from './page-paper.ts'
import { pageFontFacts } from './page-render.ts'
import { loadPdf } from './pdf-load.ts'
import { pagePdfSize, setPdfPageSizes } from './pdf-page-size.ts'
import { pdfPageHighestTextBaselinesInBrowser } from './pdfjs-browser.ts'
import type { RenderProgressReporter } from './progress.ts'
import { resolveRenderLayoutScripts } from './render-layout-scripts.ts'
import { RENDER_READY_BINDING, renderReadiness } from './render-readiness.ts'
import type { BookPlanOptions, ParsedBookPdfOptions } from './renderer.ts'

export { composedPlanFromTab, lastBookCarrierText } from './book-plan-tab.ts'
export { continuousBookNeedsScripts, usesKeepWith } from './book-render-support.ts'
export { awaitBookComposition } from './book-tab-setup.ts'

export interface BrowserBookDependencies {
  render(setup: TabSetup, pdf: Parameters<Tab['pdf']>[0], pageWidth: number, part: BookOverflowPart): Promise<PrintResult<true>>
  withTab?: TabRunner
  fontFaces(options: RenderOptions): string
  finish(pdf: Uint8Array, options: RenderOptions): Promise<Uint8Array>
  watermark?: import('./book-pdf-types.ts').BookPdfAdapter['watermark']
  fontFailures?: FontFailure[]
  progress?: RenderProgressReporter
}

interface ContinuousSrcdoc {
  html: string
  book: Book
  sheets: readonly string[]
  marginLayer: boolean
  layouts: readonly LoadedLayoutScript[]
  options: ParsedBookPdfOptions
}

function continuousSrcdoc({ html, book, sheets, marginLayer, layouts, options }: ContinuousSrcdoc): string {
  return refusedAsRender(() =>
    frameDocument(applyLanguageStyles(html, book), {
      scripts: marginLayer ? 'refuse' : book.scripts,
      nonce: newNonce(),
      dir: marginLayer ? 'ltr' : resolveDirection(book.dir, book.lang, book.title),
      ...(book.lang === undefined ? {} : { lang: book.lang }),
      sheets,
      ...(options.css === undefined ? {} : { css: options.css }),
      relayKeys: false,
      reportHeight: false,
      ...(options.origins === undefined ? {} : { origins: options.origins }),
      ...(layouts.length > 0 ? { readyCallback: RENDER_READY_BINDING } : {}),
      layoutScripts: layouts,
    }),
  )
}

async function printBook(
  html: string,
  book: Book,
  slots: PreparedSlots,
  renderOptions: ParsedBookPdfOptions,
  part: BookOverflowPart,
  layerCss: string,
  resolvedFontCss: string,
  resolvedLayoutScripts: readonly LoadedLayoutScript[],
  fontFailures: FontFailure[],
  dependencies: BrowserBookDependencies,
): Promise<PrintResult<true>> {
  if (!book.page) throw new RenderRefusedError('Printing a book needs page; set page before calling bookPdf.')
  const trim = sheetMm(book.page)
  const size = book.print && usesPressLayout(book.print) ? pressBoxes(trim, book.print).bleedBox : trim
  const paginated = book.mode === 'paginated'
  const marginLayer = part === 'margin'
  const fontCss = `${resolvedFontCss}${dependencies.fontFaces(renderOptions)}`
  const sheets = paginated
    ? []
    : refusedAsRender(() => continuousBookSheets(book, `${fontCss}${bookPageCss(book, marginLayer)}${layerCss}`))
  let composedPlan: SavedPlan | undefined
  let watermarkFont: Awaited<ReturnType<typeof pageFontFacts>> = {}
  const setup: TabSetup = paginated
    ? {
        ...paginatedPrintSetup({
          book,
          slots,
          options: renderOptions,
          fontCss,
          layouts: resolvedLayoutScripts,
          fontFailures,
          progress: dependencies.progress,
        }),
        beforeOutput: async (tab) => {
          await awaitBookComposition(tab, renderOptions.preflight)
          composedPlan = renderOptions.plan ?? (await composedPlanFromTab(tab, resolveLimits(book.limits, renderOptions.limits)))
          await renderOptions.beforeOutput?.(tab)
          if (renderOptions.watermark) watermarkFont = await pageFontFacts(tab)
        },
      }
    : {
        viewport: { width: Math.round(size.width * PX_PER_MM), height: Math.round(size.height * PX_PER_MM) },
        scripts: continuousBookNeedsScripts(html, sheets, renderOptions.css, book.scripts, marginLayer, resolvedLayoutScripts),
        html: continuousSrcdoc({ html, book, sheets, marginLayer, layouts: resolvedLayoutScripts, options: renderOptions }),
        slots,
        readiness: renderReadiness(
          marginLayer ? 'refuse' : book.scripts,
          renderOptions.waitForPageReady !== false,
          resolvedLayoutScripts.length > 0,
        ),
        ...(renderOptions.boundMs === undefined ? {} : { boundMs: renderOptions.boundMs }),
        beforeOutput: async (tab) => {
          await renderOptions.beforeOutput?.(tab)
          if (renderOptions.watermark && !marginLayer) watermarkFont = await pageFontFacts(tab)
        },
        ...assetSetup(renderOptions),
        ...fontLoadSetup(fontFailures, renderOptions.fontLoad?.report),
      }
  let output = await dependencies.render(
    setup,
    paginated ? BOOK_PRINT_OPTIONS : { ...pagePdfSize(size), ...BOOK_PRINT_OPTIONS },
    Math.round((paginated ? paginatedBookSize(book).width : size.width) * PX_PER_MM),
    part,
  )
  output = { ...output, ...watermarkFont }
  if (!composedPlan) return output
  const plan = composedPlan
  const trims = planPapers(book, plan)
  const pageSizeRemedy = (index: number) => planPageSizeRemedy(plan, index)
  if (!book.print || !usesPressLayout(book.print)) output = { ...output, bytes: await setPdfPageSizes(output.bytes, trims, pageSizeRemedy) }
  else {
    const boxes = trims.map((trim) => pressBoxes(trim, book.print as NonNullable<Book['print']>))
    const sized = await setPdfPageSizes(
      output.bytes,
      boxes.map((item) => item.bleedBox),
      pageSizeRemedy,
    )
    output = { ...output, bytes: await addPressBoxesByPage(sized, boxes, book.print.markColor) }
  }
  const document = await loadPdf(output.bytes)
  writePlanFolios(document, plan.folios)
  return { ...output, bytes: await document.save() }
}

export async function renderBrowserBookPdf(
  book: Book,
  options: ParsedBookPdfOptions,
  fontCss: string,
  dependencies: BrowserBookDependencies,
  day: AsOfDay,
): Promise<Uint8Array> {
  refuseUnsupportedChunks(book, options)
  if (book.mode !== 'paginated' && (options.plan !== undefined || options.breaks !== undefined)) {
    return Promise.reject(
      new RenderRefusedError('bookPdf with plan or breaks needs a paginated book; set mode to paginated to clear this refusal'),
    )
  }
  options = parsedBookPlanOptions(book, options)
  let resolvedLayouts: Promise<LoadedLayoutScript[]> | undefined
  const withTab = dependencies.withTab
  if (options.chunks === 'parts') return renderChunkedBrowserBookPdf({ book, options, fontCss, dependencies, day })
  return renderBookPdf(
    book,
    options,
    {
      print: async (html, book, slots, renderOptions, part, layerCss = '') => {
        resolvedLayouts ??= resolveRenderLayoutScripts(bookDocument(book).html)
        return printBook(
          html,
          book,
          slots,
          renderOptions,
          part,
          layerCss,
          fontCss,
          await resolvedLayouts,
          dependencies.fontFailures ?? [],
          dependencies,
        )
      },
      ...(withTab
        ? {
            textBaselines: (pdf: Uint8Array, pages: readonly number[]) =>
              withTab(
                {
                  viewport: { width: 1, height: 1 },
                  scripts: true,
                  html: '<!doctype html>',
                  readiness: renderReadiness('refuse', false, false),
                },
                (tab) => pdfPageHighestTextBaselinesInBrowser(tab, pdf, pages),
              ),
          }
        : {}),
      watermark: dependencies.watermark,
      finish: dependencies.finish,
      progress: dependencies.progress,
    },
    day,
  )
}

export async function renderBrowserBookPlan(
  input: Book,
  options: BookPlanOptions & { fontFailures?: FontFailure[] },
  fontCss: string,
  withTab: TabRunner,
  day: AsOfDay,
  progress?: RenderProgressReporter,
): Promise<SavedPlan> {
  return browserBookPlan({ input, options, fontCss, withTab, day, progress })
}

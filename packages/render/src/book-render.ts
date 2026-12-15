import {
  type AsOfDay,
  type Book,
  bookPageGeometries,
  type ComposeProgress,
  type FontFailure,
  type Limits,
  type OriginApproval,
  type PreflightEntry,
  type PreflightProfile,
  PX_PER_MM,
  pressBoxes,
  resolveBookPageGeometry,
  resolveDirection,
  resolveLimits,
  type Plan as SavedPlan,
  sheetMm,
  usesPressLayout,
} from '@segnavia/format'
import { BOOK_COMPOSED_ATTRIBUTE, BOOK_FAILURE_ATTRIBUTE, bookValueDocument as paginatedBookDocument } from '@segnavia/frame/book-document'
import { frameDocument, frameStyleSheets, newNonce } from '@segnavia/frame/bridge'
import type { LoadedLayoutScript } from '@segnavia/frame/layout'
import { bookDocument, type PreparedSlots } from '@segnavia/html'
import type { Page as Tab } from 'playwright-core'
import { bookPageCss, renderBookPdf } from './book-pdf.ts'
import { type ChunkBookPrintOptions, refuseUnsupportedChunks, renderChunkedBrowserBookPdf } from './book-pdf-chunk-browser.ts'
import { composedPlanFromTab, type ComposedBookPlan } from './book-plan-tab.ts'
import { browserBookPlanDetails } from './book-plan-browser.ts'
import {
  continuousBookNeedsScripts,
  paginatedBookWidth,
  parsedBookPlanOptions,
  refusedAsRender,
  selectedPlanEntries,
  selectedPlanItems,
} from './book-render-support.ts'
import { writePlanFolios } from './book-structure.ts'
import { fontLoadSetup, type TabRunner } from './browser-tab.ts'
import { RenderRefusedError } from './errors.ts'
import { type Assets, assetSetup, type RenderOptions } from './options.ts'
import type { BookOverflowPart, PrintResult } from './overflow.ts'
import { addPressBoxesByPage } from './page-paper.ts'
import { pageFontFacts } from './page-render.ts'
import { loadPdf } from './pdf-load.ts'
import { pagePdfSize, setPdfPageSizes } from './pdf-page-size.ts'
import { printTagged } from './pdf-tagging.ts'
import { pdfPageHighestTextBaselinesInBrowser } from './pdfjs-browser.ts'
import { awaitPreflightReport } from './preflight.ts'
import { composeProgressReport, type RenderProgressReporter, renderProgressDocumentOptions } from './progress.ts'
import { resolveRenderLayoutScripts } from './render-layout-scripts.ts'
import { RENDER_READY_BINDING, type RenderReadiness, renderReadiness } from './render-readiness.ts'
import type { BookPlanOptions, ParsedBookPdfOptions } from './renderer.ts'

export { composedPlanFromTab, lastBookPlanText } from './book-plan-tab.ts'
export { continuousBookNeedsScripts, usesKeepWith } from './book-render-support.ts'

export async function awaitBookComposition(tab: Tab, preflight?: ParsedBookPdfOptions['preflight']): Promise<void> {
  await tab.waitForFunction(
    ({ composed, failed }) => document.documentElement.hasAttribute(composed) || document.documentElement.hasAttribute(failed),
    {
      composed: BOOK_COMPOSED_ATTRIBUTE,
      failed: BOOK_FAILURE_ATTRIBUTE,
    },
  )
  await awaitPreflightReport(tab, preflight)
  const failure = await tab.evaluate((attribute) => document.documentElement.getAttribute(attribute), BOOK_FAILURE_ATTRIBUTE)
  if (failure) throw new RenderRefusedError(failure)
}

interface TabSetup {
  viewport: { width: number; height: number }
  scripts: boolean
  html: string
  readiness: RenderReadiness
  boundMs?: number
  beforeOutput?: (tab: Tab) => Promise<void>
  slots?: PreparedSlots
  origins?: Iterable<OriginApproval>
  assets?: Assets
  limits?: Limits
  fontFailures?: FontFailure[]
  fontLoadReport?: (report: { failures: FontFailure[] }) => void
  progressReport?: (progress: ComposeProgress) => void
}

export interface BrowserBookDependencies {
  render(setup: TabSetup, pdf: Parameters<Tab['pdf']>[0], pageWidth: number, part: BookOverflowPart): Promise<PrintResult<true>>
  withTab?: TabRunner
  fontFaces(options: RenderOptions): string
  finish(pdf: Uint8Array, options: RenderOptions): Promise<Uint8Array>
  watermark?: import('./book-pdf-types.ts').BookPdfAdapter['watermark']
  fontFailures?: FontFailure[]
  progress?: RenderProgressReporter
}

interface BookSrcdocOptions {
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
  pageNumbers?: ChunkBookPrintOptions['pageNumbers']
}

function bookSrcdoc(
  html: string,
  book: Book,
  fontCss: string,
  baseCss: string,
  hostCss: string | undefined,
  marginLayer: boolean,
  resolvedLayoutScripts: readonly LoadedLayoutScript[],
  options: BookSrcdocOptions,
): string {
  const nonce = newNonce()
  if (book.mode === 'paginated')
    return paginatedBookDocument(book, {
      nonce,
      fontCss: `${fontCss}${baseCss}`,
      css: hostCss,
      printBackground: true,
      layoutScripts: resolvedLayoutScripts,
      limits: options.limits,
      plan: options.plan,
      breaks: options.breaks ?? options.plan?.breaks,
      profile: options.profile,
      preflightSeed: options.preflightSeed,
      progress: options.progress,
      progressCallback: options.progressCallback,
      ...(options.only === undefined ? {} : { only: options.only }),
      ...(options.only === undefined ? {} : { sliceName: options.only.name }),
      ...(options.pageNumbers === undefined ? {} : { pageNumbers: options.pageNumbers }),
    })
  return frameDocument(html, {
    scripts: marginLayer ? 'refuse' : book.scripts,
    nonce,
    dir: marginLayer ? 'ltr' : resolveDirection(book.dir, book.lang, book.title),
    lang: book.lang,
    sheets: options.sheets,
    css: hostCss,
    relayKeys: false,
    reportHeight: false,
    origins: options.origins,
    readyCallback: resolvedLayoutScripts.length > 0 ? RENDER_READY_BINDING : undefined,
    layoutScripts: resolvedLayoutScripts,
  })
}

function bookCompositionOptions(options: ChunkBookPrintOptions) {
  return {
    ...renderProgressDocumentOptions(options.progress),
    ...(options.chunk === undefined ? {} : { only: options.chunk }),
  }
}

function paginatedBookTabSetup(
  book: Book,
  html: string,
  slots: PreparedSlots,
  options: RenderOptions,
  progress?: RenderProgressReporter,
): TabSetup {
  if (!book.page) throw new RenderRefusedError('Printing a book needs page; set page before calling bookPdf.')
  const sizes = bookPageGeometries(book).map((geometry) =>
    book.print && usesPressLayout(book.print) ? pressBoxes(geometry.paper, book.print).bleedBox : geometry.paper,
  )
  const size = {
    width: Math.max(...sizes.map((candidate) => candidate.width)),
    height: Math.max(...sizes.map((candidate) => candidate.height)),
  }
  return {
    viewport: { width: Math.round(size.width * PX_PER_MM), height: Math.round(size.height * PX_PER_MM) },
    scripts: true,
    html,
    slots,
    readiness: renderReadiness('refuse', false),
    boundMs: options.boundMs,
    ...assetSetup(options),
    progressReport: progress ? composeProgressReport(progress) : undefined,
  }
}

async function printBook(
  html: string,
  book: Book,
  slots: PreparedSlots,
  renderOptions: ChunkBookPrintOptions,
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
  const baseCss = `${bookPageCss(book, marginLayer || paginated)}${layerCss}`
  const sheets = paginated ? undefined : refusedAsRender(() => frameStyleSheets(book.style, book.brand, `${fontCss}${baseCss}`))
  let composedPlan: SavedPlan | undefined
  let watermarkFont: Awaited<ReturnType<typeof pageFontFacts>> = {}
  const srcdoc = refusedAsRender(() =>
    bookSrcdoc(html, book, fontCss, baseCss, renderOptions.css, marginLayer, resolvedLayoutScripts, {
      sheets,
      origins: renderOptions.origins,
      limits: renderOptions.limits,
      plan: renderOptions.plan,
      breaks: renderOptions.breaks,
      profile: renderOptions.preflight?.profile,
      preflightSeed: renderOptions.preflight?.seed,
      ...bookCompositionOptions(renderOptions),
    }),
  )
  const setup: TabSetup = paginated
    ? {
        ...paginatedBookTabSetup(book, srcdoc, slots, renderOptions, dependencies.progress),
        ...fontLoadSetup(fontFailures, renderOptions.fontLoad?.report),
        beforeOutput: async (tab) => {
          await awaitBookComposition(tab, renderOptions.preflight)
          composedPlan = renderOptions.plan ?? (await composedPlanFromTab(tab, resolveLimits(book.limits, renderOptions.limits)))
          await renderOptions.beforeOutput?.(tab)
          if (renderOptions.watermark) watermarkFont = await pageFontFacts(tab)
        },
      }
    : {
        viewport: { width: Math.round(size.width * PX_PER_MM), height: Math.round(size.height * PX_PER_MM) },
        scripts: continuousBookNeedsScripts(html, sheets ?? [], renderOptions.css, book.scripts, marginLayer, resolvedLayoutScripts),
        html: srcdoc,
        slots,
        readiness: renderReadiness(
          marginLayer ? 'refuse' : book.scripts,
          renderOptions.waitForPageReady !== false,
          resolvedLayoutScripts.length > 0,
        ),
        boundMs: renderOptions.boundMs,
        beforeOutput:
          renderOptions.beforeOutput || (renderOptions.watermark && !marginLayer)
            ? async (tab) => {
                await renderOptions.beforeOutput?.(tab)
                if (renderOptions.watermark && !marginLayer) watermarkFont = await pageFontFacts(tab)
              }
            : undefined,
        ...assetSetup(renderOptions),
        ...fontLoadSetup(fontFailures, renderOptions.fontLoad?.report),
      }
  let output = await dependencies.render(
    setup,
    paginated
      ? {
          printBackground: true,
          tagged: printTagged({ book: true, composed: false, printedDocument: false }),
          preferCSSPageSize: true,
          margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
        }
      : {
          ...pagePdfSize(size),
          printBackground: true,
          tagged: printTagged({ book: true, composed: false, printedDocument: false }),
          preferCSSPageSize: true,
          margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
        },
    Math.round((paginated ? paginatedBookWidth(book) : size.width) * PX_PER_MM),
    part,
  )
  output = { ...output, ...watermarkFont }
  if (!composedPlan) return output
  const trims = selectedPlanEntries(composedPlan.pages, renderOptions.chunk).map(({ item: page, index }) => {
    const geometry = resolveBookPageGeometry(book, page.pageGeometry)
    if (!geometry)
      throw new RenderRefusedError(
        `The plan page ${index + 1} names unknown page geometry ${JSON.stringify(page.pageGeometry)}; compute a new plan to clear this refusal.`,
      )
    return geometry.paper
  })
  const pageSizeRemedy = (index: number) => {
    const name = composedPlan?.pages[index]?.pageGeometry
    const geometry = name === undefined ? 'the default geometry' : `geometry ${JSON.stringify(name)}`
    return `Plan page ${index + 1} uses ${geometry}; check that geometry's paper or compute a new plan to clear this refusal.`
  }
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
  writePlanFolios(document, selectedPlanItems(composedPlan.folios, renderOptions.chunk))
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
  if (options.chunks === 'parts') return chunkedBrowserBookPdf({ book, options, fontCss, dependencies, day })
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

interface ChunkedBrowserBookInput {
  book: Book
  options: ParsedBookPdfOptions
  fontCss: string
  dependencies: BrowserBookDependencies
  day: AsOfDay
}

function chunkedBrowserBookPdf(input: ChunkedBrowserBookInput): Promise<Uint8Array> {
  const { fontCss, dependencies } = input
  return renderChunkedBrowserBookPdf({
    ...input,
    services: {
      plan: renderBrowserBookChunkPlan,
      print: (book, slots, options, layouts) =>
        printBook('', book, slots, options, 'body', '', fontCss, layouts, dependencies.fontFailures ?? [], dependencies),
    },
  })
}

export async function renderBrowserBookPlan(
  input: Book,
  options: BookPlanOptions & { fontFailures?: FontFailure[] },
  fontCss: string,
  withTab: TabRunner,
  day: AsOfDay,
  progress?: RenderProgressReporter,
): Promise<SavedPlan> {
  return (await renderBrowserBookPlanDetails(input, options, fontCss, withTab, day, progress)).plan
}

async function renderBrowserBookChunkPlan(
  input: Book,
  options: BookPlanOptions & { fontFailures?: FontFailure[]; plan?: SavedPlan },
  fontCss: string,
  withTab: TabRunner,
  day: AsOfDay,
  progress?: RenderProgressReporter,
): Promise<ComposedBookPlan> {
  return renderBrowserBookPlanDetails(input, options, fontCss, withTab, day, progress)
}

async function renderBrowserBookPlanDetails(
  input: Book,
  options: BookPlanOptions & { fontFailures?: FontFailure[]; plan?: SavedPlan },
  fontCss: string,
  withTab: TabRunner,
  day: AsOfDay,
  progress?: RenderProgressReporter,
): Promise<ComposedBookPlan> {
  return browserBookPlanDetails(input, options, fontCss, withTab, day, progress, {
    srcdoc: (book, planOptions, css, layouts) =>
      refusedAsRender(() =>
        bookSrcdoc('', book, css, bookPageCss(book, true), planOptions.css, false, layouts, {
          origins: planOptions.origins,
          limits: planOptions.limits,
          breaks: planOptions.breaks,
          plan: planOptions.plan,
          ...renderProgressDocumentOptions(planOptions.progress),
        }),
      ),
    setup: paginatedBookTabSetup,
    awaitComposition: awaitBookComposition,
    fontLoad: (planOptions) => fontLoadSetup(planOptions.fontFailures ?? [], planOptions.fontLoad?.report),
  })
}

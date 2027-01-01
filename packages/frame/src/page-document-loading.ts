import {
  applyLanguageStyles,
  type HtmlPage,
  isPrintedHtmlPage,
  type PrintedHtmlPage,
  printedPageAuthorHtml,
  resolvePrintedPageHtml,
} from '@segnavia/html'
import { type BuiltFrameDocument, buildFrameDocument, type FrameOptions, newNonce } from './bridge.ts'
import { newDocumentToken } from './document-token.ts'
import { type LoadedLayoutScript, layoutsUsed, loadLayoutScripts } from './layout.ts'
import { buildPrintedPageValueDocument, type printedPageValueDocument } from './printed-page-document.ts'
import { buildShownPageDocument, type ShownPageDocumentOptions } from './shown-page-document.ts'
import type { PreparedSlots } from './slot-render.ts'

type LiveDocumentOptions = Required<Pick<FrameOptions, 'nonce' | 'documentToken' | 'layoutScripts'>>
type LayoutDocumentBuilder = (live: LiveDocumentOptions) => BuiltFrameDocument

function loadLayoutDocument(
  html: string,
  build: LayoutDocumentBuilder,
  loaded: (document: BuiltFrameDocument, hasLayoutScripts: boolean) => void,
  failed: (error: unknown) => void,
  loadLayouts: (html: string) => Promise<LoadedLayoutScript[]>,
): void {
  const write = (layoutScripts: readonly LoadedLayoutScript[]) => {
    try {
      loaded(build({ nonce: newNonce(), documentToken: newDocumentToken(), layoutScripts }), layoutScripts.length > 0)
    } catch (error) {
      failed(error)
    }
  }
  if (layoutsUsed(html).length === 0) {
    write([])
    return
  }
  void loadLayouts(html).then(write, failed)
}

export function loadPrintedPageDocument(
  source: PrintedHtmlPage | HtmlPage,
  options: Omit<Parameters<typeof printedPageValueDocument>[1], 'nonce' | 'documentToken' | 'layoutScripts'>,
  loaded: (document: BuiltFrameDocument, hasLayoutScripts: boolean) => void,
  failed: (error: unknown) => void,
  loadLayouts = loadLayoutScripts,
): void {
  const page = isPrintedHtmlPage(source) ? source : resolvePrintedPageHtml(source)
  loadLayoutDocument(
    printedPageAuthorHtml(page),
    (live) => buildPrintedPageValueDocument(page, { ...options, ...live }),
    loaded,
    failed,
    loadLayouts,
  )
}

export function loadPageDocument(
  page: HtmlPage,
  options: Omit<FrameOptions, 'nonce' | 'documentToken'>,
  loaded: (document: BuiltFrameDocument, hasLayoutScripts: boolean) => void,
  failed: (error: unknown) => void,
  loadLayouts = loadLayoutScripts,
): void {
  loadLayoutDocument(
    page.html,
    (live) => buildFrameDocument(applyLanguageStyles(page.html, page), { ...options, ...live }),
    loaded,
    failed,
    loadLayouts,
  )
}

export function loadShownPageDocument(
  page: HtmlPage,
  resolved: PreparedSlots | undefined,
  options: ShownPageDocumentOptions,
  loaded: (document: BuiltFrameDocument, hasLayoutScripts: boolean) => void,
  failed: (error: unknown) => void,
  loadLayouts = loadLayoutScripts,
): void {
  loadLayoutDocument(page.html, (live) => buildShownPageDocument(page, resolved, { ...options, ...live }), loaded, failed, loadLayouts)
}

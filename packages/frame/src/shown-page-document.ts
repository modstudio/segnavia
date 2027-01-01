import { type FontFailure, type OriginApproval, type PreflightProfile, pageDirection, printProperties } from '@segnavia/format'
import { applyLanguageStyles, type HtmlPage } from '@segnavia/html'
import { type BuiltFrameDocument, buildFrameDocument, frameStyleSheets } from './bridge.ts'
import type { LoadedLayoutScript } from './layout.ts'
import type { PreparedSlots } from './slot-render.ts'
import { slotHtml } from './slot-render.ts'

export interface ShownPageDocumentOptions {
  baseCss?: string | undefined
  css?: string | undefined
  csp?: string | undefined
  origins?: Iterable<OriginApproval> | undefined
  fontFailures?: FontFailure[] | undefined
  preflight?: PreflightProfile | undefined
  layoutScripts?: readonly LoadedLayoutScript[] | undefined
  documentToken?: string | undefined
  reportLinks?: boolean | undefined
}

export function shownPageDocument(
  page: HtmlPage,
  resolved: PreparedSlots | undefined,
  options: ShownPageDocumentOptions & { nonce: string },
): string {
  return buildShownPageDocument(page, resolved, options).html
}

export function buildShownPageDocument(
  page: HtmlPage,
  resolved: PreparedSlots | undefined,
  options: ShownPageDocumentOptions & { nonce: string },
): BuiltFrameDocument {
  const html = slotHtml(page.html, resolved)
  return buildFrameDocument(applyLanguageStyles(html, page), {
    scripts: page.scripts,
    nonce: options.nonce,
    dir: pageDirection({ ...page, html }),
    lang: page.lang,
    fonts: page.style?.fonts,
    fontFailures: options.fontFailures,
    sheets: frameStyleSheets(page.style, page.brand, `${page.print ? printProperties(page.print) : ''}${options.baseCss ?? ''}`),
    css: options.css,
    csp: options.csp,
    origins: options.origins,
    preflight: options.preflight,
    relayKeys: false,
    layoutScripts: options.layoutScripts,
    documentToken: options.documentToken,
    reportLinks: options.reportLinks,
  })
}

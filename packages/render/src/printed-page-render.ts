import type { FontFailure, PageList } from '@segnavia/format'
import { newNonce, StyleSheetRefusedError } from '@segnavia/frame/bridge'
import type { LoadedLayoutScript } from '@segnavia/frame/layout'
import {
  PRINTED_PAGE_COMPOSED_ATTRIBUTE,
  PRINTED_PAGE_FAILURE_ATTRIBUTE,
  printedPageValueDocument,
} from '@segnavia/frame/printed-page-document'
import { type HtmlPage, isPrintedHtmlPage, type PrintedHtmlPage } from '@segnavia/html'
import type { Page as Tab } from 'playwright-core'
import { RenderRefusedError } from './errors.ts'
import { fontFaces } from './font-faces.ts'
import type { ComposedRenderOptions } from './options.ts'
import { renderPageValueDocument } from './page-document.ts'
import { awaitPreflightReport, type ComposedPreflight } from './preflight.ts'
import { renderProgressDocumentOptions } from './progress.ts'
import { RENDER_READY_BINDING } from './render-readiness.ts'

export function renderedPageDocument(
  page: HtmlPage | PrintedHtmlPage,
  options: ComposedRenderOptions & { pageList?: PageList | undefined },
  printing = false,
  fontCss = '',
  fontFailures: FontFailure[] = [],
  layoutScripts?: readonly LoadedLayoutScript[],
  only?: number,
): string {
  try {
    if (!isPrintedHtmlPage(page) && !page.printedPages) {
      return renderPageValueDocument(page, options, printing, undefined, fontCss, fontFailures, layoutScripts)
    }
    return printedPageValueDocument(page, {
      nonce: newNonce(),
      baseCss: `${fontCss}${fontFaces(options.fonts, options.origins)}`,
      css: options.css,
      layoutScripts,
      readyCallback: RENDER_READY_BINDING,
      limits: options.limits,
      fontFailures,
      origins: options.origins,
      profile: options.preflight?.profile,
      preflightSeed: options.preflight?.seed,
      ...(options.pageList ? { pageList: options.pageList } : {}),
      ...renderProgressDocumentOptions(options.progress),
      ...(only === undefined ? {} : { only }),
    })
  } catch (error) {
    if (error instanceof StyleSheetRefusedError) throw new RenderRefusedError(error.message)
    throw error
  }
}

export async function awaitPrintedPageComposition(
  tab: Tab,
  page: HtmlPage | PrintedHtmlPage,
  preflight?: ComposedPreflight,
): Promise<void> {
  if (!page.printedPages) return
  // The render's own bound governs composition.
  await tab.waitForFunction(
    ({ composed, failed }) => document.documentElement.hasAttribute(composed) || document.documentElement.hasAttribute(failed),
    {
      composed: PRINTED_PAGE_COMPOSED_ATTRIBUTE,
      failed: PRINTED_PAGE_FAILURE_ATTRIBUTE,
    },
    { timeout: 0 },
  )
  await awaitPreflightReport(tab, preflight)
  const failure = await tab.evaluate((attribute) => document.documentElement.getAttribute(attribute), PRINTED_PAGE_FAILURE_ATTRIBUTE)
  if (failure) throw new RenderRefusedError(`The printed-page composer failed: ${failure}`)
}

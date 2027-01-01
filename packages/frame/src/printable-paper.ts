import {
  fitPage,
  type Imposed,
  type Imposition,
  type impose,
  pageDirection,
  pagePlacementLayout,
  printPadding,
  printProperties,
} from '@segnavia/format'
import { applyLanguageStyles, type HtmlPage } from '@segnavia/html'
import { buildFrameDocument, frameSandbox, frameStyleSheets, newNonce } from './bridge.ts'
import { placementBox } from './imposed-paper.ts'
import { layoutsForHtml } from './layout.ts'
import type { PrintablePagesOptions } from './print-document.ts'
import { PRINT_COLOR_CSS } from './slide-print-document.ts'
import { escapeHtml } from './svg.ts'

export type PrintablePaperOptions = {
  [Option in keyof PrintablePagesOptions]: PrintablePagesOptions[Option] | undefined
} & {
  /** Makes the token of each placed frame's document, for frames written into a live page. */
  newToken?: (() => string) | undefined
  reportLinks?: boolean | undefined
}

export function printablePlacementFrame(
  page: HtmlPage,
  imposition: Imposition,
  placement: ReturnType<typeof impose>['placements'][number],
  options: PrintablePaperOptions,
): { document: ReturnType<typeof buildFrameDocument>; markup: string } {
  const fit = fitPage(page, placement, imposition.fit, options.pageWidths)
  const layout = pagePlacementLayout(page.size, placement, fit)
  const properties = page.print ? printProperties(page.print) : ''
  const padding = layout.inset ? printPadding(placement.bleed) : ''
  const document = buildFrameDocument(applyLanguageStyles(page.html, page), {
    scripts: page.scripts,
    nonce: options.nonce ?? newNonce(),
    dir: pageDirection(page),
    lang: page.lang,
    fonts: page.style?.fonts,
    sheets: frameStyleSheets(page.style, page.brand, `${PRINT_COLOR_CSS}${properties}${padding}${options.baseCss ?? ''}`),
    css: options.css,
    csp: options.cspExtra || undefined,
    reportHeight: false,
    relayKeys: false,
    layoutScripts: layoutsForHtml(page.html, options.layoutScripts ?? []),
    printBackground: true,
    origins: options.origins,
    documentToken: options.newToken?.(),
    reportLinks: options.reportLinks,
  })
  const markup = placementBox(
    (dimensions) =>
      `<iframe sandbox="${frameSandbox(page.scripts, options.forms)}" srcdoc="${escapeHtml(document.html)}" style="position:absolute;${dimensions};border:0;display:block"></iframe>`,
    placement,
    layout,
    fit.scale,
  )
  return { document, markup }
}

export function printablePaperFrames(
  pages: HtmlPage[],
  imposition: Imposition,
  imposed: Imposed,
  paper: number,
  options: PrintablePaperOptions = {},
  side: 'front' | 'back' = 'front',
) {
  return imposed.placements
    .filter((placement) => placement.paper === paper && placement.side === side)
    .map((placement) => printablePlacementFrame(pages[placement.page] as HtmlPage, imposition, placement, options))
}

// Builds only the positioned placement boxes for one physical paper, so the
// browser element and the print document use exactly the same frame markup.
export function printablePaper(
  pages: HtmlPage[],
  imposition: Imposition,
  imposed: Imposed,
  paper: number,
  options: PrintablePaperOptions = {},
  side: 'front' | 'back' = 'front',
): string {
  return printablePaperFrames(pages, imposition, imposed, paper, options, side)
    .map((frame) => frame.markup)
    .join('')
}

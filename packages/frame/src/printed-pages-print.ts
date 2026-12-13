import {
  type Imposition,
  mixedImpositionGeometryRefusal,
  paperViewport,
  printedSectionPapers,
  sharedImpositionPress,
} from '@segnavia/format'
import { type HtmlPage, isPrintedHtmlPage, type PrintedHtmlPage, printedPageAuthorHtml, resolvePrintedPageHtml } from '@segnavia/html'
import { frameSandbox, newNonce } from './bridge.ts'
import { imposedPaperBodies, imposedPaperDocument, placementBox } from './imposed-paper.ts'
import { layoutsForHtml } from './layout.ts'
import { type PrintablePagesOptions, printablePaper } from './print-document.ts'
import { measurePrintedPageCount } from './printed-page-count.ts'
import { printedPageValueDocument } from './printed-page-document.ts'
import { type ComposedPagePlacement, imposeComposedPages } from './printed-pages-imposition.ts'
import { escapeHtml } from './svg.ts'

function printedViewport(page: HtmlPage | PrintedHtmlPage): { width: number; height: number } {
  if (!page.print) throw new RangeError('A composed page needs print paper before it can be placed on an imposed sheet.')
  return paperViewport(page.print)
}

function composedFrame(page: HtmlPage | PrintedHtmlPage, index: number, expectedCount: number, options: PrintablePagesOptions): string {
  const viewport = printedViewport(page)
  const resolved = resolvePrintedPageHtml(page)
  const srcdoc = printedPageValueDocument(resolved, {
    nonce: options.nonce ?? newNonce(),
    css: options.css,
    only: index,
    expectedCount,
    printBackground: true,
    layoutScripts: layoutsForHtml(printedPageAuthorHtml(resolved), options.layoutScripts ?? []),
    limits: options.limits,
    origins: options.origins,
  })
  return `<iframe sandbox="${frameSandbox('refuse')}" srcdoc="${escapeHtml(srcdoc)}" style="width:${viewport.width}px;height:${viewport.height}px;border:0;display:block"></iframe>`
}

function placedComposedFrame(item: ComposedPagePlacement & { page: HtmlPage | PrintedHtmlPage; options: PrintablePagesOptions }): string {
  const { composedPage, options, page, placement, total } = item
  const layout = {
    kind: 'fluid' as const,
    piece: printedViewport(page),
    inset: false,
    paper: placement.bleedBox,
  }
  return placementBox(() => composedFrame(page, composedPage, total, options), placement, layout, 1)
}

function imposedBodies(
  pages: (HtmlPage | PrintedHtmlPage)[],
  imposition: Imposition,
  counts: ReadonlyMap<HtmlPage | PrintedHtmlPage, number>,
  options: PrintablePagesOptions,
) {
  const pageCounts = pages.map((page) => (isPrintedHtmlPage(page) || page.printedPages ? (counts.get(page) ?? 0) : 1))
  const { imposed, placements } = imposeComposedPages(imposition, pageCounts, sharedImpositionPress(pages))
  const placementBody = (paper: number, side: 'front' | 'back') =>
    placements
      .filter(({ placement }) => placement.paper === paper && placement.side === side)
      .map((item) => {
        const page = pages[item.inputPage]
        if (!page) throw new RangeError(`The placement names missing input page ${String(item.inputPage)}.`)
        if (isPrintedHtmlPage(page) || page.printedPages) return placedComposedFrame({ ...item, page, options })
        const onePlacement = { ...imposed, placements: [{ ...item.placement, page: 0 }] }
        return printablePaper([page], imposition, onePlacement, item.placement.paper, options, item.placement.side)
      })
      .join('')
  return { bodies: imposedPaperBodies(imposed, placementBody), imposed }
}

export async function printedPagesPrintDocument(
  pages: (HtmlPage | PrintedHtmlPage)[],
  imposition: Imposition,
  options: PrintablePagesOptions & { deadlineAt: number },
): Promise<{ html: string; paper: { width: number; height: number }; sheets: number }> {
  const geometryRefusal = mixedImpositionGeometryRefusal(pages)
  if (geometryRefusal) throw new RangeError(geometryRefusal)
  const printed = pages.filter((page) => page.printedPages)
  for (const page of printed) {
    const resolved = resolvePrintedPageHtml(page)
    const pieces = printedSectionPapers(resolved)
    const sectionRefusal = mixedImpositionGeometryRefusal(pieces)
    if (sectionRefusal) throw new RangeError(sectionRefusal)
  }
  const counts = new Map<HtmlPage | PrintedHtmlPage, number>()
  for (const page of printed) {
    counts.set(
      page,
      await measurePrintedPageCount(
        page,
        {
          nonce: options.nonce,
          css: options.css,
          layoutScripts: options.layoutScripts,
          limits: options.limits,
          origins: options.origins,
        },
        options.deadlineAt,
      ),
    )
  }
  const { bodies, imposed } = imposedBodies(pages, imposition, counts, options)
  return {
    html: imposedPaperDocument(imposed.paper, ' dir="ltr"', bodies),
    paper: imposed.paper,
    sheets: bodies.length,
  }
}

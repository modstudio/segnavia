import {
  type ComposedPagePlacement,
  Imposition,
  type ImpositionInput,
  imposeComposedPages,
  printedImpositionRefusal,
  printedPagePlacementLayout,
  printedSectionPapers,
  sharedImpositionPress,
  sheetMm,
} from '@segnavia/format'
import { type HtmlPage, type PrintedHtmlPage, printedPageAuthorHtml, resolvePrintedPageHtml } from '@segnavia/html'
import { frameSandbox, newNonce } from './bridge.ts'
import { imposedPaperBodies, imposedPaperDocument, placementBox } from './imposed-paper.ts'
import { layoutsForHtml } from './layout.ts'
import { type PrintablePagesOptions, printablePlacementFrame } from './print-document.ts'
import { measurePrintedPageCount } from './printed-page-count.ts'
import { printedPageValueDocument } from './printed-page-document.ts'
import { escapeHtml } from './svg.ts'

type PageWithPrintedPages = PrintedHtmlPage | (HtmlPage & { printedPages: NonNullable<HtmlPage['printedPages']> })

function hasPrintedPages(page: HtmlPage | PrintedHtmlPage): page is PageWithPrintedPages {
  return Boolean(page.printedPages)
}

function composedFrame(
  item: ComposedPagePlacement,
  page: HtmlPage | PrintedHtmlPage,
  options: PrintablePagesOptions,
  dimensions: string,
): string {
  const resolved = resolvePrintedPageHtml(page)
  const srcdoc = printedPageValueDocument(resolved, {
    nonce: options.nonce ?? newNonce(),
    css: options.css,
    only: item.composedPage,
    expectedCount: item.total,
    printBackground: true,
    layoutScripts: layoutsForHtml(printedPageAuthorHtml(resolved), options.layoutScripts ?? []),
    limits: options.limits,
    origins: options.origins,
  })
  return `<iframe sandbox="${frameSandbox('refuse')}" srcdoc="${escapeHtml(srcdoc)}" style="position:absolute;${dimensions};border:0;display:block"></iframe>`
}

function placedComposedFrame(item: ComposedPagePlacement & { page: HtmlPage | PrintedHtmlPage; options: PrintablePagesOptions }): string {
  const { options, page, placement } = item
  if (!page.print) {
    throw new RangeError(
      'A composed page needs print paper before it can be placed on an imposed sheet; ' +
        'declare print.paper on the page, or print without imposition.',
    )
  }
  const layout = printedPagePlacementLayout(page.print, placement)
  return placementBox((dimensions) => composedFrame(item, page, options, dimensions), placement, layout, 1)
}

function imposedBodies(
  pages: (HtmlPage | PrintedHtmlPage)[],
  imposition: Imposition,
  counts: ReadonlyMap<HtmlPage | PrintedHtmlPage, number>,
  options: PrintablePagesOptions,
) {
  const pageCounts = pages.map((page) => (hasPrintedPages(page) ? (counts.get(page) ?? 0) : 1))
  const imposed = imposeComposedPages(imposition, pageCounts, sharedImpositionPress(pages))
  const placementBody = (paper: number, side: 'front' | 'back') =>
    imposed.placements
      .filter(({ placement }) => placement.paper === paper && placement.side === side)
      .map((item) => {
        const page = pages[item.inputPage]
        if (!page) throw new RangeError(`The placement names missing input page ${String(item.inputPage)}.`)
        if (hasPrintedPages(page)) return placedComposedFrame({ ...item, page, options })
        return printablePlacementFrame(page, imposition, item.placement, options).markup
      })
      .join('')
  return { bodies: imposedPaperBodies(imposed, placementBody), imposed }
}

function resolvedImposition(pages: readonly (HtmlPage | PrintedHtmlPage)[], impositionInput: ImpositionInput | undefined): Imposition {
  const declared = pages.find((page) => hasPrintedPages(page) && page.imposition)?.imposition
  if (declared && impositionInput !== undefined) {
    throw new RangeError("The Document already declares an imposition. Remove the render call's imposition, or the Document's.")
  }
  if (declared) return declared
  if (impositionInput !== undefined) return Imposition.parse(impositionInput)
  const page = pages.find(hasPrintedPages)
  if (!page) throw new RangeError('Pages without a Document imposition need a render-call imposition.')
  if (!page.print) {
    throw new RangeError(
      'A composed page needs print paper before it can be placed on an imposed sheet; ' +
        'declare print.paper on the page, or print without imposition.',
    )
  }
  const paper = sheetMm(page.print)
  return Imposition.parse({ paper: { ...paper, unit: 'mm' }, columns: 1, rows: 1, cell: paper })
}

export async function printedPagesPrintDocument(
  pages: (HtmlPage | PrintedHtmlPage)[],
  impositionInput: ImpositionInput | undefined,
  options: PrintablePagesOptions & { deadlineAt: number },
): Promise<{ html: string; paper: { width: number; height: number }; sheets: number }> {
  const imposition = resolvedImposition(pages, impositionInput)
  const printed = pages.filter(hasPrintedPages)
  const effectivePapers = printed.flatMap((page) => {
    const resolved = resolvePrintedPageHtml(page)
    const pieces = printedSectionPapers(resolved)
    return pieces.length > 0 ? pieces : [{ print: resolved.print }]
  })
  const impositionRefusal = printedImpositionRefusal(effectivePapers, imposition)
  if (impositionRefusal) throw new RangeError(impositionRefusal)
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

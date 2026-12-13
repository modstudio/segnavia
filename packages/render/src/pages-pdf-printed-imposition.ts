import {
  type Imposition,
  type OmittedImpositionMark,
  type OutlineSource,
  printedPagePlacementLayout,
  printedPagePrint,
  sharedImpositionPress,
} from '@segnavia/format'
import type { HtmlPage, PrintedHtmlPage } from '@segnavia/html'
import { writeImposedPdfOutlines } from './imposed-pdf-outlines.ts'
import { resolveImposedPdf } from './imposed-pdf-sides.ts'
import type { ComposedRenderOptions } from './options.ts'
import type { PiecePlacement } from './pages-imposition.ts'
import { composeImposedPdf, type ImposedPdfPiece } from './pdf-compose.ts'
import { loadPdf } from './pdf-load.ts'
import { addPdfOutline } from './pdf-outline.ts'

export interface PrintedPdfSource {
  page: HtmlPage | PrintedHtmlPage
  bytes: Uint8Array
  name: string
  outlineSource?: OutlineSource
}

export interface PrintedPdfImpositionReports {
  marks?(omittedMarks: OmittedImpositionMark[]): void
  progress?(done: number, total: number): void
}

export function requiredPdfBytes(bytes: Uint8Array | undefined, name: string): Uint8Array {
  if (!bytes) throw new Error(`${name} produced no PDF bytes.`)
  return bytes
}

export async function printedPdfPageCounts(sources: readonly Pick<PrintedPdfSource, 'bytes'>[]): Promise<number[]> {
  return Promise.all(sources.map(async ({ bytes }) => (await loadPdf(bytes)).getPageCount()))
}

export function printedPlacement(
  source: Pick<PrintedPdfSource, 'page'>,
  placement: Parameters<typeof printedPagePlacementLayout>[1],
): PiecePlacement {
  return { placement, layout: printedPagePlacementLayout(printedPagePrint(source.page), placement) }
}

export function printedPdfPieces(
  sources: readonly PrintedPdfSource[],
  counts: readonly number[],
  composed: ReturnType<typeof resolveImposedPdf>['composed'],
  options: { inputPages?: readonly number[]; artifacts?: readonly boolean[] } = {},
): ImposedPdfPiece[] {
  const inputPages = options.inputPages ?? sources.map((_, index) => index)
  const artifacts = options.artifacts ?? []
  return sources.flatMap((source, sourceIndex) => {
    const inputPage = inputPages[sourceIndex] ?? sourceIndex
    return Array.from({ length: counts[sourceIndex] ?? 0 }, (_, sourcePage) => ({
      key: `printed-page-${String(inputPage)}-${String(sourcePage)}`,
      name: source.name,
      bytes: source.bytes,
      sourcePage,
      artifact: artifacts[sourceIndex] ?? false,
      placements: composed
        .filter((item) => item.inputPage === inputPage && item.composedPage === sourcePage + 1)
        .map(({ placement }) => printedPlacement(source, placement)),
    }))
  })
}

export async function composePrintedImpositionPdf(
  sources: readonly PrintedPdfSource[],
  imposition: Imposition,
  reports: PrintedPdfImpositionReports = {},
): Promise<Uint8Array> {
  const counts = await printedPdfPageCounts(sources)
  const press = sharedImpositionPress(sources.map(({ page }) => page))
  const resolved = resolveImposedPdf(imposition, counts, press, (omittedMarks) => reports.marks?.(omittedMarks))
  const output = await composeImposedPdf(
    resolved.imposed,
    printedPdfPieces(sources, counts, resolved.composed),
    resolved.sides,
    imposition.markColor,
    (done, total) => reports.progress?.(done, total),
  )
  return writeImposedPdfOutlines(
    output,
    sources.map((source, inputPage) => ({
      bytes: source.bytes,
      inputPage,
      ...(source.outlineSource ? { source: source.outlineSource } : {}),
    })),
    resolved.composed,
    resolved.imposed.sides,
  )
}

export async function imposePagePdf(
  page: HtmlPage | PrintedHtmlPage,
  bytes: Uint8Array | undefined,
  options: Pick<ComposedRenderOptions, 'marks'> & { outlineSource?: OutlineSource },
  progress: (done: number, total: number) => void,
): Promise<Uint8Array> {
  const output = requiredPdfBytes(bytes, 'The composed printed page')
  if (!page.imposition) return addPdfOutline(output, options.outlineSource)
  const source = {
    page,
    bytes: output,
    name: 'The composed printed page',
    ...(options.outlineSource ? { outlineSource: options.outlineSource } : {}),
  }
  return composePrintedImpositionPdf([source], page.imposition, {
    marks: (omittedMarks) => options.marks?.report?.({ omittedMarks }),
    progress,
  })
}

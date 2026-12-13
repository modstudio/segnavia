import {
  Imposition,
  type ImpositionPlacement,
  impose,
  impositionBoxes,
  impositionMarks,
  mixedImpositionGeometryRefusal,
  type OmittedImpositionMark,
  printBoxes,
  printedImpositionRefusal,
  printedSectionPapers,
  sharedImpositionPress,
} from '@segnavia/format'
import type { HtmlPage, PreparedSlots, PrintedHtmlPage } from '@segnavia/html'
import { type InputRefusal, type RenderInputRef, RenderRefusedError } from './errors.ts'
import { type ComposedRenderOptions, innerLimits } from './options.ts'
import type { PrintResult } from './overflow.ts'
import type { PiecePlacement } from './pages-imposition.ts'
import { composeImposedPdf } from './pdf-compose.ts'
import { loadPdf } from './pdf-load.ts'
import type { RenderProgressReporter } from './progress.ts'
import { settleRenderInputs } from './render-inputs.ts'
import { slotsForDocument } from './slot-document.ts'
import type { WatermarkPart } from './watermark-stamp.ts'

export interface PrintedPdfSource {
  page: HtmlPage | PrintedHtmlPage
  bytes: Uint8Array
  name: string
}

interface SourcePage {
  source: PrintedPdfSource
  sourcePage: number
}

export interface PrintedPdfImpositionReports {
  marks?(omittedMarks: OmittedImpositionMark[]): void
  progress?(done: number, total: number): void
}

interface PrintedRenderInput {
  ref: RenderInputRef
  page: HtmlPage | PrintedHtmlPage
  frames: readonly number[]
}

interface PrintedRenderServices {
  pagePdf(
    page: HtmlPage | PrintedHtmlPage,
    slots: PreparedSlots,
    options: ComposedRenderOptions,
    inputIndex: number,
    tagged: boolean,
  ): Promise<PrintResult>
  watermark?(parts: readonly WatermarkPart[], pageCount?: number): Promise<Uint8Array[]>
  progress?: RenderProgressReporter
}

export interface RenderedPrintedImposition {
  output?: Uint8Array
  refused: InputRefusal[]
}

export function pagesPdfImposition(
  pages: readonly (HtmlPage | PrintedHtmlPage)[],
  opts: { imposition?: unknown; preferCssPageSize?: boolean },
): Imposition | undefined {
  const declared = pages.flatMap((page) => (page.imposition ? [page.imposition] : []))
  if (opts.imposition && declared.length > 0) {
    throw new RenderRefusedError("The Document already declares an imposition. Remove the render call's imposition, or the Document's.")
  }
  const input = opts.imposition ?? declared[0]
  if (!input) return undefined
  const imposition = Imposition.parse(input)
  for (const page of pages) {
    if (!page.printedPages) continue
    const refusal = mixedImpositionGeometryRefusal(printedSectionPapers(page))
    if (refusal) throw new RenderRefusedError(refusal)
  }
  const geometryRefusal = mixedImpositionGeometryRefusal(pages)
  if (geometryRefusal) throw new RenderRefusedError(geometryRefusal)
  const printed = pages.filter((page) => page.printedPages)
  const printedRefusal = printed.length > 0 ? printedImpositionRefusal(printed, imposition) : undefined
  if (printedRefusal) throw new RenderRefusedError(printedRefusal)
  if (opts.preferCssPageSize) {
    throw new RenderRefusedError(
      'Pages in an imposition take their size from its paper. Remove preferCssPageSize, or remove the imposition, to clear this refusal.',
    )
  }
  return imposition
}

function printedPlacement(source: PrintedPdfSource, placement: ImpositionPlacement): PiecePlacement {
  const print = source.page.print
  if (!print) throw new Error(`${source.name} has no print geometry.`)
  const boxes = printBoxes(print)
  return {
    placement,
    layout: {
      kind: 'fixed',
      piece: { width: boxes.media.width, height: boxes.media.height },
      inset: false,
      paper: {
        x: placement.trim.x - boxes.trim.x,
        y: placement.trim.y - boxes.trim.y,
        width: boxes.media.width,
        height: boxes.media.height,
      },
    },
  }
}

async function sourcePages(sources: readonly PrintedPdfSource[]): Promise<SourcePage[]> {
  const pages: SourcePage[] = []
  for (const source of sources) {
    const count = (await loadPdf(source.bytes)).getPageCount()
    for (let sourcePage = 0; sourcePage < count; sourcePage += 1) pages.push({ source, sourcePage })
  }
  return pages
}

export async function composePrintedImpositionPdf(
  sources: readonly PrintedPdfSource[],
  imposition: Imposition,
  reports: PrintedPdfImpositionReports = {},
): Promise<Uint8Array> {
  const pages = await sourcePages(sources)
  const press = sharedImpositionPress(sources.map(({ page }) => page))
  const imposed = impose(imposition, pages.length, press)
  const boxes = impositionBoxes(imposition, press)
  const marks = impositionMarks(imposition, press)
  reports.marks?.(marks.flatMap((side) => side.omittedMarks))
  return composeImposedPdf(
    imposed,
    pages.map(({ source, sourcePage }, page) => ({
      key: `printed-page-${String(page)}`,
      name: source.name,
      bytes: source.bytes,
      sourcePage,
      placements: imposed.placements
        .filter((placement) => placement.page === page)
        .map((placement) => printedPlacement(source, placement)),
    })),
    boxes.map((sideBoxes) => ({ boxes: sideBoxes, marks: marks.find((entry) => entry.side === sideBoxes.side) })),
    imposition.markColor,
    reports.progress,
  )
}

export async function renderPrintedImpositionPdf(
  inputs: PrintedRenderInput[],
  slots: PreparedSlots,
  imposition: Imposition,
  opts: ComposedRenderOptions,
  services: PrintedRenderServices,
): Promise<RenderedPrintedImposition> {
  const settled = await settleRenderInputs(
    inputs.map((input) => ({ ...input.ref, input })),
    async ({ input }) => ({
      input,
      rendered: await services.pagePdf(
        input.page,
        slotsForDocument(slots, [input.frames]),
        { ...opts, limits: innerLimits(opts.limits), press: undefined, overflow: undefined },
        input.ref.index,
        true,
      ),
    }),
    (input) => input.index,
  )
  if (settled.refused.length > 0) return { refused: settled.refused }
  const accepted = settled.accepted.map(({ value }) => value)
  const parts = accepted.map(({ input, rendered }) => ({ ...rendered, page: input.page }))
  const watermarked = services.watermark ? await services.watermark(parts) : parts.map(({ bytes }) => bytes)
  opts.overflow?.report?.({ entries: accepted.flatMap(({ rendered }) => (rendered.overflow ? [rendered.overflow] : [])) })
  return {
    output: await composePrintedImpositionPdf(
      accepted.map(({ input }, index) => ({
        page: input.page,
        bytes: watermarked[index] as Uint8Array,
        name: `The composed printed input ${String(input.ref.index + 1)}`,
      })),
      imposition,
      {
        marks: (omittedMarks) => opts.marks?.report?.({ omittedMarks }),
        progress: (done, total) => services.progress?.report('impose', done, total),
      },
    ),
    refused: [],
  }
}

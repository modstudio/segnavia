import { type HtmlPage, type PrintedHtmlPage, printedPageDirection } from '@segnavia/html'
import {
  concatTransformationMatrix,
  endMarkedContent,
  type PDFArray,
  type PDFDocument,
  type PDFEmbeddedPage,
  PDFName,
  PDFNumber,
  PDFOperator,
  type PDFPage,
  popGraphicsState,
  pushGraphicsState,
} from 'pdf-lib'
import type { TabRunner } from './browser-tab.ts'
import { RenderRefusedError } from './errors.ts'
import { assetSetup } from './options.ts'
import type { PageFontFacts } from './overflow.ts'
import { loadPdf } from './pdf-load.ts'
import type { ReceivedPageFacts } from './received-page.ts'
import type { RenderDeadline } from './render-deadline.ts'
import type { ParsedPagePdfOptions } from './renderer.ts'
import { fitWatermarkText } from './watermark-fit.ts'
import { type WatermarkPage, watermarkDocument } from './watermark-markup.ts'
import { watermarkPageNumbers } from './watermark-options.ts'

interface WatermarkSourcePagePart extends PageFontFacts {
  bytes: Uint8Array
  page: HtmlPage | PrintedHtmlPage
  pageFacts?: never
  physicalPages?: readonly number[]
}

interface WatermarkExplicitPageFactsPart {
  bytes: Uint8Array
  page?: never
  pageFacts: readonly WatermarkPageFacts[]
  physicalPages?: readonly number[]
}

export type WatermarkPart = WatermarkSourcePagePart | WatermarkExplicitPageFactsPart

export interface WatermarkPageFacts extends PageFontFacts {
  direction: WatermarkPage['direction']
  lang?: string
}

export function watermarkPartFromFacts(
  bytes: Uint8Array,
  pageFacts: readonly WatermarkPageFacts[],
  physicalPages?: readonly number[],
): WatermarkPart {
  return { bytes, pageFacts, ...(physicalPages ? { physicalPages } : {}) }
}

function watermarkPartPageFacts(part: WatermarkPart, pageCount: number): readonly WatermarkPageFacts[] {
  if (part.pageFacts) {
    if (part.pageFacts.length !== pageCount) {
      throw new RenderRefusedError(
        `The watermark has font and direction facts for ${part.pageFacts.length} pages, but the laid-out part has ${pageCount}; rebuild the output to clear this refusal.`,
      )
    }
    return part.pageFacts
  }
  const facts: WatermarkPageFacts = {
    direction: printedPageDirection(part.page),
    ...(part.page.lang ? { lang: part.page.lang } : {}),
    ...(part.fontFamily ? { fontFamily: part.fontFamily } : {}),
    ...(part.fontFaceCss ? { fontFaceCss: part.fontFaceCss } : {}),
  }
  return Array.from({ length: pageCount }, () => facts)
}

interface ApplyWatermarkOptions {
  pageCount?: number
  physicalPageOffset?: number
  reportPageCount?: (count: number) => void
  validateSelection?: boolean
}

export function uniqueCss<T>(parts: readonly T[], select: (part: T) => string | undefined): string {
  return [
    ...new Set(
      parts.flatMap((part) => {
        const css = select(part)
        return css ? [css] : []
      }),
    ),
  ].join('')
}

export async function watermarkPages(pdf: Uint8Array): Promise<WatermarkPage[]> {
  const document = await loadPdf(pdf)
  return document.getPages().map((page) => {
    const media = page.getMediaBox()
    const trim = page.getTrimBox()
    return {
      media: { width: media.width, height: media.height },
      trim: { x: trim.x - media.x, y: trim.y - media.y, width: trim.width, height: trim.height },
      direction: 'ltr' as const,
    }
  })
}

export interface WatermarkPlacement {
  layerPage: number
  outputPage: number
}

export interface ReceivedWatermarkPlacement extends WatermarkPlacement {
  facts: ReceivedPageFacts
}

interface EmbeddedPagePlacement {
  x: number
  y: number
  width: number
  height: number
  matrix?: readonly [number, number, number, number, number, number]
}

function stampEmbeddedPage(
  output: PDFDocument,
  page: PDFPage,
  embedded: PDFEmbeddedPage,
  bounds: { x: number; y: number; width: number; height: number },
  placement: EmbeddedPagePlacement,
): void {
  const bbox = output.context.obj([
    PDFNumber.of(bounds.x),
    PDFNumber.of(bounds.y),
    PDFNumber.of(bounds.x + bounds.width),
    PDFNumber.of(bounds.y + bounds.height),
  ]) as PDFArray
  const properties = output.context.obj({ Type: 'Pagination', Subtype: 'Watermark', BBox: bbox })
  page.pushOperators(PDFOperator.of('BDC' as never, [PDFName.of('Artifact'), properties as never]))
  if (placement.matrix) page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...placement.matrix))
  page.drawPage(embedded, { x: placement.x, y: placement.y, width: placement.width, height: placement.height })
  page.pushOperators(...(placement.matrix ? [popGraphicsState()] : []), endMarkedContent())
}

export async function stampReceivedWatermark(
  output: PDFDocument,
  layer: Uint8Array,
  placements: readonly ReceivedWatermarkPlacement[],
): Promise<Uint8Array> {
  const source = await loadPdf(layer)
  if (source.getPageCount() !== placements.length) {
    throw new RenderRefusedError(
      `The watermark layer has ${source.getPageCount()} pages for ${placements.length} selected output pages; rebuild the watermark layer to clear this refusal.`,
    )
  }
  for (const { layerPage, outputPage, facts } of placements) {
    if (outputPage < 1 || outputPage > output.getPageCount() || layerPage < 0 || layerPage >= source.getPageCount()) {
      throw new RenderRefusedError(
        `The watermark layer could not be matched to output page ${outputPage}; rebuild the output to clear this refusal.`,
      )
    }
    const page = output.getPage(outputPage - 1)
    const embedded = await output.embedPage(source.getPage(layerPage))
    const { frame, matrix } = facts
    stampEmbeddedPage(output, page, embedded, frame, {
      x: 0,
      y: 0,
      width: facts.viewed.media.width,
      height: facts.viewed.media.height,
      matrix,
    })
  }
  return output.save()
}

async function stampWatermarkMapped(pdf: Uint8Array, layer: Uint8Array, placements: readonly WatermarkPlacement[]): Promise<Uint8Array> {
  if (placements.length === 0) return pdf
  const output = await loadPdf(pdf)
  const source = await loadPdf(layer)
  for (const { layerPage: layerIndex, outputPage } of placements) {
    if (outputPage < 1 || outputPage > output.getPageCount() || layerIndex < 0 || layerIndex >= source.getPageCount()) {
      throw new RenderRefusedError(
        `The watermark layer could not be matched to output page ${outputPage}; rebuild the output to clear this refusal.`,
      )
    }
    const page = output.getPage(outputPage - 1)
    const media = page.getMediaBox()
    const trim = page.getTrimBox()
    const embedded = await output.embedPage(source.getPage(layerIndex))
    stampEmbeddedPage(output, page, embedded, trim, { x: media.x, y: media.y, width: media.width, height: media.height })
  }
  return output.save()
}

export async function stampWatermark(pdf: Uint8Array, layer: Uint8Array, placements: readonly WatermarkPlacement[]): Promise<Uint8Array> {
  const source = await loadPdf(layer)
  if (source.getPageCount() !== placements.length) {
    throw new RenderRefusedError(
      `The watermark layer has ${source.getPageCount()} pages for ${placements.length} selected output pages; rebuild the watermark layer to clear this refusal.`,
    )
  }
  return stampWatermarkMapped(pdf, layer, placements)
}

export async function stampWatermarkParts(
  parts: readonly Uint8Array[],
  layer: Uint8Array,
  selected: readonly { part: number; page: number }[],
): Promise<Uint8Array[]> {
  if (selected.length === 0) return [...parts]
  const layerDocument = await loadPdf(layer)
  if (layerDocument.getPageCount() !== selected.length) {
    throw new RenderRefusedError(
      `The watermark layer has ${layerDocument.getPageCount()} pages for ${selected.length} selected output pages; rebuild the watermark layer to clear this refusal.`,
    )
  }
  const byPart = new Map<number, Array<{ page: number; layer: number }>>()
  for (const [layerIndex, selection] of selected.entries()) {
    const entries = byPart.get(selection.part) ?? []
    entries.push({ page: selection.page, layer: layerIndex })
    byPart.set(selection.part, entries)
  }
  return Promise.all(
    parts.map(async (part, partIndex) => {
      const entries = byPart.get(partIndex)
      if (!entries) return part
      return stampWatermarkMapped(
        part,
        layer,
        entries.map((entry) => ({ layerPage: entry.layer, outputPage: entry.page })),
      )
    }),
  )
}

export async function applyWatermark(
  parts: readonly WatermarkPart[],
  options: ParsedPagePdfOptions,
  fontCss: string,
  deadline: RenderDeadline,
  withTab: TabRunner,
  applyOptions: ApplyWatermarkOptions = {},
): Promise<Uint8Array[]> {
  if (!options.watermark) return parts.map((part) => part.bytes)
  const { pageCount, physicalPageOffset = 0, reportPageCount, validateSelection = true } = applyOptions
  const geometries = await Promise.all(parts.map((part) => watermarkPages(part.bytes)))
  let nextPhysicalPage = physicalPageOffset + 1
  const mapped = geometries.flatMap((partPages, partIndex) => {
    const part = parts[partIndex]
    if (!part) return []
    const pageFacts = watermarkPartPageFacts(part, partPages.length)
    const physical = part.physicalPages?.map((page) => page + physicalPageOffset) ?? partPages.map(() => nextPhysicalPage++)
    return pageFacts.map((facts, pageIndex) => {
      const page = partPages[pageIndex]
      const physicalPage = physical[pageIndex]
      if (!page || physicalPage === undefined) throw new Error('The watermark page facts did not match their laid-out pages.')
      return {
        part: partIndex,
        page: pageIndex + 1,
        physical: physicalPage,
        geometry: {
          ...page,
          direction: facts.direction,
          ...(facts.lang ? { lang: facts.lang } : {}),
          ...(facts.fontFamily ? { fontFamily: facts.fontFamily } : {}),
        },
      }
    })
  })
  const laidOutPageCount = pageCount ?? mapped.length
  reportPageCount?.(laidOutPageCount)
  const selectedNumbers = new Set(watermarkPageNumbers(options.watermark, physicalPageOffset + laidOutPageCount, validateSelection))
  const selected = mapped.filter((entry) => selectedNumbers.has(entry.physical))
  if (selected.length === 0) return parts.map((part) => part.bytes)
  const html = watermarkDocument(
    options.watermark,
    selected.map((entry) => entry.geometry),
    `${fontCss}${uniqueCss(parts, (part) => (part.pageFacts ? undefined : part.fontFaceCss))}${uniqueCss(
      parts.flatMap((part) => part.pageFacts ?? []),
      (facts) => facts.fontFaceCss,
    )}`,
  )
  const layer = await withTab(
    {
      viewport: { width: 1024, height: 768 },
      scripts: false,
      html,
      readiness: { author: false },
      deadline,
      ...assetSetup(options),
    },
    async (tab) => {
      await tab.evaluate(fitWatermarkText, undefined)
      return tab.pdf({
        printBackground: true,
        preferCSSPageSize: true,
        margin: { top: '0', right: '0', bottom: '0', left: '0' },
      })
    },
  )
  return stampWatermarkParts(
    parts.map((part) => part.bytes),
    layer,
    selected.map((entry) => ({ part: entry.part, page: entry.page })),
  )
}

export function watermarkCopyStamper(options: ParsedPagePdfOptions, fontCss: string, deadline: RenderDeadline, withTab: TabRunner) {
  let physicalPageOffset = 0
  return {
    stamp: async (parts: readonly WatermarkPart[], pageCount?: number): Promise<Uint8Array[]> => {
      let renderedPageCount = 0
      const output = await applyWatermark(parts, options, fontCss, deadline, withTab, {
        pageCount,
        physicalPageOffset,
        reportPageCount: (value) => {
          renderedPageCount = value
        },
        validateSelection: false,
      })
      physicalPageOffset += renderedPageCount
      return output
    },
    validate: (): void => {
      if (options.watermark) watermarkPageNumbers(options.watermark, physicalPageOffset)
    },
  }
}

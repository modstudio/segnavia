import { type Imposition, type OutlineSource, printPadding, printProperties, sharedImpositionPress } from '@segnavia/format'
import { type HtmlPage, isPrintedHtmlPage, type PreparedSlots, type PrintedHtmlPage } from '@segnavia/html'
import type { InputRefusal, RenderInputRef } from './errors.ts'
import { writeImposedPdfOutlines } from './imposed-pdf-outlines.ts'
import { resolveImposedPdf } from './imposed-pdf-sides.ts'
import { type ComposedRenderOptions, innerLimits } from './options.ts'
import type { PrintResult } from './overflow.ts'
import { groupPieces, type PiecePlacement, pieceGeometry } from './pages-imposition.ts'
import { printedPdfPieces, requiredPdfBytes } from './pages-pdf-printed-imposition.ts'
import { composeImposedPdf } from './pdf-compose.ts'
import { pt } from './pdf-geometry.ts'
import { loadPdf } from './pdf-load.ts'
import { setPdfPageSize } from './pdf-page-size.ts'
import { pagesTagged } from './pdf-tagging.ts'
import type { RenderProgressReporter } from './progress.ts'
import { settleRenderInputs } from './render-inputs.ts'
import { slotsForDocument } from './slot-document.ts'
import type { WatermarkPart } from './watermark-stamp.ts'

interface RenderInput {
  ref: RenderInputRef
  page: HtmlPage | PrintedHtmlPage
  frames: readonly number[]
  outlineSource?: OutlineSource
}

interface RenderServices {
  pagePdf(
    page: HtmlPage | PrintedHtmlPage,
    slots: PreparedSlots,
    options: ComposedRenderOptions,
    inputIndex: number,
    tagged: boolean,
  ): Promise<PrintResult>
  piecePdf(
    page: HtmlPage,
    slots: PreparedSlots,
    geometry: ReturnType<typeof pieceGeometry>,
    css: string,
    options: ComposedRenderOptions,
    tagged: boolean,
  ): Promise<PrintResult>
  fontFaces(options: ComposedRenderOptions): string
  watermark?(parts: readonly WatermarkPart[], pageCount?: number): Promise<Uint8Array[]>
  progress?: RenderProgressReporter
}

interface RenderRequest {
  inputs: RenderInput[]
  slots: PreparedSlots
  imposition: Imposition
  opts: ComposedRenderOptions
  services: RenderServices
}

export interface RenderedPrintedImposition {
  output?: Uint8Array
  refused: InputRefusal[]
}

interface RenderedPart {
  input: RenderInput
  inputPage: number
  rendered: PrintResult
  group?: ReturnType<typeof groupPieces>[number]
}

const PIECE_SIZE_REMEDY =
  'An imposition piece prints at its paper, so the content or a CSS rule changed the paper Chromium produced; ' +
  'remove an @page size rule or the rule that resizes the page to clear this refusal.'

function printedRenderOptions(opts: ComposedRenderOptions): ComposedRenderOptions {
  const options = { ...opts }
  delete options.press
  delete options.overflow
  const limits = innerLimits(opts.limits)
  if (limits) options.limits = limits
  else delete options.limits
  return options
}

async function declarePieceTrimBox(pdf: Uint8Array, placement: PiecePlacement): Promise<Uint8Array> {
  const geometry = pieceGeometry(placement)
  if (!geometry.padding) return pdf
  const document = await loadPdf(pdf)
  for (const page of document.getPages()) {
    const media = page.getMediaBox()
    page.setTrimBox(
      media.x + pt(geometry.padding.left),
      media.y + pt(geometry.padding.bottom),
      media.width - pt(geometry.padding.left) - pt(geometry.padding.right),
      media.height - pt(geometry.padding.bottom) - pt(geometry.padding.top),
    )
  }
  return document.save()
}

async function renderPrinted(request: RenderRequest, tagged: boolean) {
  const printed = request.inputs.flatMap((input, inputPage) => (input.page.printedPages ? [{ input, inputPage }] : []))
  return settleRenderInputs(
    printed.map((item) => ({ ...item.input.ref, item })),
    async ({ item }) => ({
      ...item,
      rendered: await request.services.pagePdf(
        item.input.page,
        slotsForDocument(request.slots, [item.input.frames]),
        printedRenderOptions(request.opts),
        item.input.ref.index,
        tagged,
      ),
    }),
    (input) => input.index,
  )
}

async function composedCounts(inputs: readonly RenderInput[], printed: readonly RenderedPart[]): Promise<number[]> {
  const byInput = new Map(printed.map((part) => [part.input, part.rendered]))
  return Promise.all(
    inputs.map(async (input) => {
      const rendered = byInput.get(input)
      return rendered ? (await loadPdf(requiredPdfBytes(rendered.bytes, `Input ${String(input.ref.index + 1)}`))).getPageCount() : 1
    }),
  )
}

function globalOwners(counts: readonly number[]): number[] {
  return counts.flatMap((count, inputPage) => Array.from({ length: count }, () => inputPage))
}

async function renderPlain(
  request: RenderRequest,
  tagged: boolean,
  counts: readonly number[],
  imposed: ReturnType<typeof resolveImposedPdf>['imposed'],
) {
  const owners = globalOwners(counts)
  const pages = owners.flatMap((owner) => (request.inputs[owner]?.page ? [request.inputs[owner].page] : []))
  const groups = groupPieces(pages, imposed, request.imposition.fit, request.opts.pageWidths).filter((group) => {
    const page = request.inputs[owners[group.page] ?? -1]?.page
    return page ? !page.printedPages : false
  })
  const baseCss = request.services.fontFaces(request.opts)
  return settleRenderInputs(
    groups.map((group) => ({ group, ...(request.inputs[owners[group.page] ?? -1]?.ref ?? { index: group.page }) })),
    async ({ group }) => {
      const inputPage = owners[group.page] ?? -1
      const input = request.inputs[inputPage]
      const placement = group.placements[0]
      if (!input || !placement || isPrintedHtmlPage(input.page))
        throw new Error(`The plain piece for page ${String(group.page)} is missing.`)
      const geometry = pieceGeometry(placement)
      const printCss = input.page.print ? printProperties(input.page.print) : ''
      const paddingCss = geometry.padding ? printPadding(geometry.padding) : ''
      const css = `${printCss}${paddingCss}${baseCss}`
      const rendered = await request.services.piecePdf(
        input.page,
        slotsForDocument(request.slots, [input.frames]),
        geometry,
        css,
        { ...request.opts, limits: innerLimits(request.opts.limits) },
        tagged,
      )
      request.services.progress?.report('set', 1, 1, input.ref.index)
      const bytes = await declarePieceTrimBox(await setPdfPageSize(rendered.bytes, geometry.paper, PIECE_SIZE_REMEDY), placement)
      return { input, inputPage, group, rendered: { ...rendered, bytes } }
    },
    (input) => input.index,
  )
}

interface RenderedComposition {
  request: RenderRequest
  resolved: ReturnType<typeof resolveImposedPdf>
  counts: readonly number[]
  parts: readonly RenderedPart[]
  watermarked: readonly Uint8Array[]
}

async function composeRenderedOutput({ request, resolved, counts, parts, watermarked }: RenderedComposition): Promise<Uint8Array> {
  const { imposition, opts, services } = request
  const printed = parts.filter(({ group }) => !group)
  const plain = parts.filter(({ group }) => Boolean(group))
  const bytesFor = (index: number) => requiredPdfBytes(watermarked[index], `Input ${String(parts[index]?.input.ref.index ?? index)}`)
  const printedSources = printed.map((part, index) => ({
    page: part.input.page,
    bytes: bytesFor(index),
    name: `The composed printed input ${String(part.input.ref.index + 1)}`,
    ...(part.input.outlineSource ? { outlineSource: part.input.outlineSource } : {}),
  }))
  const artifacts = parts.map((part, index) => watermarked[index] !== part.rendered.bytes)
  const pieces = printedPdfPieces(
    printedSources,
    printed.map(({ inputPage }) => counts[inputPage] ?? 0),
    resolved.composed,
    {
      inputPages: printed.map(({ inputPage }) => inputPage),
      artifacts,
    },
  )
  pieces.push(
    ...plain.map((part, index) => ({
      key: part.group?.key ?? `plain-${String(index)}`,
      name: `The rendered piece for input ${String(part.input.ref.index + 1)}`,
      bytes: bytesFor(printed.length + index),
      artifact: artifacts[printed.length + index] ?? false,
      placements: part.group?.placements ?? [],
    })),
  )
  pieces.sort(
    (left, right) =>
      (left.placements[0]?.placement.page ?? Number.POSITIVE_INFINITY) - (right.placements[0]?.placement.page ?? Number.POSITIVE_INFINITY),
  )
  const output = await composeImposedPdf(resolved.imposed, pieces, resolved.sides, imposition.markColor, (done, total) => {
    services.progress?.report('impose', done, total)
  })
  opts.overflow?.report?.({ entries: parts.flatMap(({ rendered }) => (rendered.overflow ? [rendered.overflow] : [])) })
  const outlines = parts.map((part, index) => ({
    bytes: bytesFor(index),
    inputPage: part.inputPage,
    ...(part.input.outlineSource ? { source: part.input.outlineSource } : {}),
  }))
  return writeImposedPdfOutlines(output, outlines, resolved.composed, resolved.imposed.sides)
}

export async function renderPrintedImpositionPdf(request: RenderRequest): Promise<RenderedPrintedImposition> {
  const { inputs, imposition, opts, services } = request
  const tagged = pagesTagged(
    inputs.map(({ page }) => isPrintedHtmlPage(page)),
    inputs.some(({ page }) => !isPrintedHtmlPage(page)),
  )
  const settledPrinted = await renderPrinted(request, tagged)
  if (settledPrinted.refused.length > 0) return { refused: settledPrinted.refused }
  const printed: RenderedPart[] = settledPrinted.accepted.map(({ value }) => value)
  const counts = await composedCounts(inputs, printed)
  const press = sharedImpositionPress(inputs.map(({ page }) => page))
  const resolved = resolveImposedPdf(imposition, counts, press, (omittedMarks) => opts.marks?.report?.({ omittedMarks }))
  const settledPlain = await renderPlain(request, tagged, counts, resolved.imposed)
  if (settledPlain.refused.length > 0) return { refused: settledPlain.refused }
  const plain: RenderedPart[] = settledPlain.accepted.map(({ value }) => value)
  const parts = [...printed, ...plain]
  const watermarkParts = parts.map(({ input, rendered }) => ({ ...rendered, page: input.page }))
  const watermarked = services.watermark ? await services.watermark(watermarkParts) : watermarkParts.map(({ bytes }) => bytes)
  return {
    output: await composeRenderedOutput({ request, resolved, counts, parts, watermarked }),
    refused: [],
  }
}

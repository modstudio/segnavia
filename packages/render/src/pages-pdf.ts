import { type Imposition, type OutlineSource, printPadding, printProperties, sharedImpositionPress } from '@segnavia/format'
import { type HtmlPage, isPrintedHtmlPage, type PreparedSlots, type PrintedHtmlPage } from '@segnavia/html'
import { type BookDestination, namedDestinations } from './book-destinations.ts'
import { writeDocumentOutlines } from './book-structure.ts'
import { type InputRefusal, type RenderInputRef, RenderInputsRefusedError, RenderRefusedError } from './errors.ts'
import { resolveImposedPdf } from './imposed-pdf-sides.ts'
import { inputRefusalLedger, refuseOrContinue } from './input-refusal-ledger.ts'
import { type ComposedRenderOptions, innerLimits } from './options.ts'
import type { PrintResult } from './overflow.ts'
import { groupPieces, type PieceGeometry, pieceGeometry } from './pages-imposition.ts'
import { renderPrintedImpositionPdf } from './pages-pdf-imposed-render.ts'
import { pagesPdfImposition } from './pages-pdf-imposition-policy.ts'
import { composeImposedPdf } from './pdf-compose.ts'
import { pt } from './pdf-geometry.ts'
import { joinPdfs } from './pdf-join.ts'
import { loadPdf } from './pdf-load.ts'
import { setPdfPageSize } from './pdf-page-size.ts'
import { pagesTagged } from './pdf-tagging.ts'
import type { RenderProgressReporter } from './progress.ts'
import { renderInputRef, settleRenderInputs } from './render-inputs.ts'
import type { ParsedPagesPdfOptions } from './renderer.ts'
import { slotsForDocument } from './slot-document.ts'
import type { WatermarkPart } from './watermark-stamp.ts'

type RenderPagesPdfOptions = ComposedRenderOptions & Pick<ParsedPagesPdfOptions, 'imposition' | 'skipRefused'>

interface PagesPdfServices {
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
    geometry: PieceGeometry,
    css: string,
    options: ComposedRenderOptions,
    tagged: boolean,
  ): Promise<PrintResult>
  fontFaces(options: ComposedRenderOptions): string
  finish(pdf: Uint8Array, options: Pick<ComposedRenderOptions, 'effects' | 'limits' | 'press'>): Promise<Uint8Array>
  watermark?(parts: readonly WatermarkPart[], pageCount?: number): Promise<Uint8Array[]>
  progress?: RenderProgressReporter
}

const watermarkParts = (services: PagesPdfServices, parts: readonly WatermarkPart[], pageCount?: number) =>
  services.watermark ? services.watermark(parts, pageCount) : Promise.resolve(parts.map((part) => part.bytes))

export interface RenderPagesPdfInput {
  ref: RenderInputRef
  page: HtmlPage | PrintedHtmlPage
  frames: readonly number[]
  outlineSource?: OutlineSource
}

export function renderPagesPdfInputs(
  pages: (HtmlPage | PrintedHtmlPage)[],
  frameGroups: readonly (readonly number[])[] = pages.map((_, index) => [index]),
  outlineSources: readonly (OutlineSource | undefined)[] = [],
  refs: readonly RenderInputRef[] = pages.map(renderInputRef),
): RenderPagesPdfInput[] {
  return pages.map((page, position) => ({
    ref: refs[position] ?? renderInputRef(page, position),
    page,
    frames: frameGroups[position] ?? [],
    ...(outlineSources[position] ? { outlineSource: outlineSources[position] } : {}),
  }))
}

async function declarePieceTrimBox(pdf: Uint8Array, geometry: PieceGeometry): Promise<Uint8Array> {
  if (!geometry.padding) return pdf
  const document = await loadPdf(pdf)
  for (const page of document.getPages()) {
    const media = page.getMediaBox()
    const left = pt(geometry.padding.left)
    const bottom = pt(geometry.padding.bottom)
    page.setTrimBox(
      media.x + left,
      media.y + bottom,
      media.width - left - pt(geometry.padding.right),
      media.height - bottom - pt(geometry.padding.top),
    )
  }
  return document.save()
}

async function composedPdf(
  inputs: (RenderPagesPdfInput & { page: HtmlPage })[],
  slots: PreparedSlots,
  imposition: Imposition,
  opts: RenderPagesPdfOptions,
  services: PagesPdfServices,
): Promise<RenderedPagesPdf> {
  const pages = inputs.map(({ page }) => page)
  const press = sharedImpositionPress(pages)
  const { imposed, sides } = resolveImposedPdf(imposition, pages.length, press, (omittedMarks) => opts.marks?.report?.({ omittedMarks }))
  const groups = groupPieces(pages, imposed, imposition.fit, opts.pageWidths)
  const setTotals = new Map<number, number>()
  for (const group of groups) {
    const input = inputs[group.page]
    if (input) setTotals.set(input.ref.index, (setTotals.get(input.ref.index) ?? 0) + 1)
  }
  const setDone = new Map<number, number>()
  const baseCss = services.fontFaces(opts)
  const settled = await settleRenderInputs(
    groups.map((group) => ({ group, ...(inputs[group.page]?.ref ?? { index: group.page }) })),
    async ({ group }) => {
      const input = inputs[group.page]
      const page = input?.page
      const first = group.placements[0]
      const pageFrames = input?.frames
      if (!page || !first || pageFrames === undefined) throw new Error(`The piece for page ${group.page} has no placement.`)
      const geometry = pieceGeometry(first)
      const css = `${page.print ? printProperties(page.print) : ''}${geometry.padding ? printPadding(geometry.padding) : ''}${baseCss}`
      const piece = await services.piecePdf(
        page,
        slotsForDocument(slots, [pageFrames]),
        geometry,
        css,
        {
          ...opts,
          limits: innerLimits(opts.limits),
        },
        pagesTagged([isPrintedHtmlPage(page)], true),
      )
      const done = (setDone.get(input.ref.index) ?? 0) + 1
      setDone.set(input.ref.index, done)
      services.progress?.report('set', done, setTotals.get(input.ref.index) ?? done, input.ref.index)
      return {
        group,
        rendered: {
          ...piece,
          bytes: await declarePieceTrimBox(
            await setPdfPageSize(
              piece.bytes,
              geometry.paper,
              'An imposition piece prints at its paper, so the content or a CSS rule changed the paper Chromium produced; remove an @page size rule or the rule that resizes the page to clear this refusal.',
            ),
            geometry,
          ),
        },
      }
    },
    (input) => input.index,
  )
  if (settled.refused.length > 0) return { refused: settled.refused }
  const rendered = settled.accepted.map(({ value }) => value)
  const watermarked = await watermarkParts(
    services,
    rendered.map(({ group, rendered: part }) => ({
      ...part,
      page: pages[group.page] as HtmlPage,
      physicalPages: [group.page + 1],
    })),
    pages.length,
  )
  return {
    output: await composeImposedPdf(
      imposed,
      rendered.map(({ group }, index) => ({
        key: group.key,
        name: `The rendered piece for input ${inputs[group.page]?.ref.index ?? group.page}`,
        bytes: watermarked[index] as Uint8Array,
        placements: group.placements,
      })),
      sides,
      imposition.markColor,
      (done, total) => services.progress?.report('impose', done, total),
    ),
    refused: [],
  }
}

async function renderUnimposedPagesPdf(
  inputs: RenderPagesPdfInput[],
  slots: PreparedSlots,
  opts: RenderPagesPdfOptions,
  services: PagesPdfServices,
  priorRefusals: readonly InputRefusal[],
): Promise<RenderedPagesPdf> {
  const pages = inputs.map(({ page }) => page)
  const tagged = pagesTagged(pages.map(isPrintedHtmlPage), false)
  const settled = await settleRenderInputs(
    inputs.map((input) => ({ ...input.ref, input })),
    async ({ input }) => ({
      input,
      rendered: await services.pagePdf(
        input.page,
        slotsForDocument(slots, [input.frames]),
        { ...opts, limits: innerLimits(opts.limits), press: undefined, overflow: undefined },
        input.ref.index,
        tagged,
      ),
    }),
    (input) => input.index,
  )
  const ledger = inputRefusalLedger(priorRefusals)
  ledger.add(settled.refused)
  const refused = refuseOrContinue(ledger, settled.accepted.length, Boolean(opts.skipRefused))
  const accepted = settled.accepted.map(({ value }) => value)
  const rendered = accepted.map(({ rendered }) => rendered)
  const watermarked = await watermarkParts(
    services,
    accepted.map(({ input, rendered: part }) => ({ ...part, page: input.page })),
  )
  const output = await services.finish(
    await joinWithOutlines(
      watermarked,
      accepted.map(({ input }) => input.outlineSource),
    ),
    opts,
  )
  opts.overflow?.report?.({ entries: rendered.flatMap((part) => (part.overflow ? [part.overflow] : [])) })
  return { output, refused }
}

interface RenderedPagesPdf {
  output?: Uint8Array
  refused: InputRefusal[]
}

function completed(
  output: Uint8Array,
  ledger: ReturnType<typeof inputRefusalLedger>,
  survivors: number,
  opts: RenderPagesPdfOptions,
): RenderedPagesPdf {
  return { output, refused: refuseOrContinue(ledger, survivors, Boolean(opts.skipRefused)) }
}

async function retryImposition(
  inputs: RenderPagesPdfInput[],
  slots: PreparedSlots,
  opts: RenderPagesPdfOptions,
  services: PagesPdfServices,
  ledger: ReturnType<typeof inputRefusalLedger>,
  currentRefusals: readonly InputRefusal[],
  remainingPasses: number,
): Promise<RenderedPagesPdf> {
  ledger.add(currentRefusals)
  refuseOrContinue(ledger, inputs.length - currentRefusals.length, Boolean(opts.skipRefused))
  const refusedIndexes = new Set(currentRefusals.map(({ index }) => index))
  const survivors = inputs.filter((input) => !refusedIndexes.has(input.ref.index))
  if (survivors.length === 0 || remainingPasses <= 0) throw new RenderInputsRefusedError(ledger.entries())
  return renderPagesPdfPass(survivors, slots, opts, services, ledger, remainingPasses - 1)
}

export async function renderPagesPdf(
  pages: (HtmlPage | PrintedHtmlPage)[],
  slots: PreparedSlots,
  opts: RenderPagesPdfOptions,
  services: PagesPdfServices,
  inputs: RenderPagesPdfInput[] = renderPagesPdfInputs(pages),
  priorRefusals: readonly InputRefusal[] = [],
): Promise<Uint8Array> {
  const rendered = await renderPagesPdfPass(inputs, slots, opts, services, inputRefusalLedger(priorRefusals), inputs.length)
  if (rendered.refused.length > 0) opts.skipRefused?.report(rendered.refused)
  if (!rendered.output) throw new RenderInputsRefusedError(rendered.refused)
  return rendered.output
}

async function renderPagesPdfPass(
  inputs: RenderPagesPdfInput[],
  slots: PreparedSlots,
  opts: RenderPagesPdfOptions,
  services: PagesPdfServices,
  ledger: ReturnType<typeof inputRefusalLedger>,
  remainingPasses: number,
): Promise<RenderedPagesPdf> {
  const pages = inputs.map(({ page }) => page)
  if (pages.length === 0 && ledger.entries().length > 0) throw new RenderInputsRefusedError(ledger.entries())
  if (pages.length === 0) throw new RenderRefusedError('There is nothing to render. Pass at least one page to clear this refusal.')
  const imposition = pagesPdfImposition(pages, opts)
  if (!imposition) return renderUnimposedPagesPdf(inputs, slots, opts, services, ledger.entries())
  const printed = pages.filter((page) => page.printedPages)
  if (printed.length > 0) {
    const composed = await renderPrintedImpositionPdf({ inputs, slots, imposition, opts, services })
    if (!composed.output) return retryImposition(inputs, slots, opts, services, ledger, composed.refused, remainingPasses)
    return completed(await services.finish(composed.output, opts), ledger, inputs.length, opts)
  }
  if (!pages.every((page): page is HtmlPage => !isPrintedHtmlPage(page))) {
    throw new RenderRefusedError(
      'A sectioned printed page could not be imposed with other pages; print without imposition to clear this refusal.',
    )
  }
  const composed = await composedPdf(inputs as (RenderPagesPdfInput & { page: HtmlPage })[], slots, imposition, opts, services)
  if (!composed.output) return retryImposition(inputs, slots, opts, services, ledger, composed.refused, remainingPasses)
  return completed(await services.finish(composed.output, opts), ledger, inputs.length, opts)
}

async function joinWithOutlines(parts: Uint8Array[], sources: readonly (OutlineSource | undefined)[]): Promise<Uint8Array> {
  const inputs: { source: OutlineSource; destinations: Map<string, BookDestination> }[] = []
  let offset = 0
  for (const [index, bytes] of parts.entries()) {
    const source = sources[index]
    const document = await loadPdf(bytes)
    if (source) {
      const destinations = new Map(
        [...namedDestinations(document)].map(([id, destination]) => [id, { ...destination, page: destination.page + offset }]),
      )
      inputs.push({ source, destinations })
    }
    offset += document.getPageCount()
  }
  const joined = await loadPdf(await joinPdfs(parts))
  writeDocumentOutlines(joined, inputs)
  return joined.save()
}

import { Cover } from '@segnavia/format'
import { resolveDeckMedia } from '@segnavia/frame/print-document'
import {
  fillPageAsOfBindings,
  isPrintedHtmlPage,
  type PreparedSlots,
  parseDocument,
  printedPageAuthorHtml,
  printedPageDirection,
  resolveEdition,
} from '@segnavia/html'
import { type Browser, type BrowserContext, chromium, type Page as Tab } from 'playwright-core'
import { prepareRenderBook } from './book-expansion.ts'
import { printBookPartWithPlacedPdf } from './book-placed-pdf.ts'
import { renderBrowserBookPdf, renderBrowserBookPlan } from './book-render.ts'
import { resolveRenderDeck } from './brand.ts'
import { raceBrowserDisconnect } from './browser-disconnect.ts'
import { keepBrowser } from './browser-keeper.ts'
import { type BrowserTabSetup, renderInBrowserTab } from './browser-tab.ts'
import { coverImagePlan } from './cover-image.ts'
import { renderDeckPdf, resolveDeckFonts } from './deck-pdf.ts'
import { renderDeckVideo } from './deck-video.ts'
import { withDocumentMetadata } from './document-metadata.ts'
import { pdfWithBackdropRasters } from './effects/raster.ts'
import { launchUnavailable, RenderRefusedError, relaunchUnavailable } from './errors.ts'
import { fontFaces } from './font-faces.ts'
import { NO_NETWORK_ARGS } from './no-network-args.ts'
import { copyLimits, enforceDeckLimits, innerLimits, type OverflowEntry } from './options.ts'
import { outputDate } from './output-date.ts'
import { resolveRenderDayContext } from './page-as-of.ts'
import { prepareRenderedPage, prepareRenderedPageValue } from './page-document.ts'
import { renderPreparedPageImage } from './page-image-render.ts'
import { renderPagePdf } from './page-render.ts'
import { composePrintedImpositionPdf } from './pages-pdf-printed-imposition.ts'
import { renderPagesPdfOperation } from './pages-pdf-operation.ts'
import { enforce } from './pdf-finish.ts'
import { createMergePdfsOperation } from './pdf-merge.ts'
import { addPdfOutline } from './pdf-outline.ts'
import { finishPdfWithBrowser } from './pdf-output.ts'
import { createPdfPageImageOperation } from './pdf-page-image.ts'
import { pagesTagged } from './pdf-tagging.ts'
import { surfacePreflight, withPreflightSeed } from './preflight.ts'
import { composeProgressReport, renderProgressReporter, renderProgressStages } from './progress.ts'
import { proofRasterImage } from './proof-image.ts'
import { createProtectPdf } from './protect-pdf.ts'
import { parseRenderCallOptions } from './render-call-options.ts'
import { type RenderDeadline, withinBound, withinRenderPermit } from './render-deadline.ts'
import { renderFailure } from './render-failure.ts'
import { resolveRenderLayoutScripts } from './render-layout-scripts.ts'
import { renderQueue } from './render-queue.ts'
import { renderReadiness } from './render-readiness.ts'
import { DEFAULT_JS_HEAP_MB, RENDER_BOUND_MS, type Renderer, type RendererOptions } from './renderer.ts'
import { renderSlideImage } from './slide-image.ts'
import { effectiveCopySlots, renderSlotCopyPdfs } from './slot-copies.ts'
import { slotCopyProgress } from './slot-copy-progress.ts'
import { slotsForDocument } from './slot-document.ts'
import { fillDeckForDay, filledPage } from './slot-fill.ts'
import { stampReceivedPdf } from './stamp-pdf.ts'
import { deckVideoNewId, prepareDeckVideoOptions } from './video-options.ts'
import { watermarkCopyStamper, watermarkPartFromFacts } from './watermark-stamp.ts'

export * from './public.ts'

export async function openRenderer(options: RendererOptions): Promise<Renderer> {
  const heapMb = options.jsHeapMb ?? DEFAULT_JS_HEAP_MB
  const keeper = keepBrowser(() =>
    chromium.launch({
      executablePath: options.executablePath,
      args: [...(options.args ?? []), ...NO_NETWORK_ARGS, `--js-flags=--max-old-space-size=${heapMb}`],
    }),
  )
  try {
    await keeper.browser()
  } catch (error) {
    throw launchUnavailable(options.executablePath, error)
  }
  let closed = false
  const queue = renderQueue(options.concurrency ?? 2)
  const { acquire, release } = queue
  const protectPdf = createProtectPdf()

  async function withTab<T>(
    setup: BrowserTabSetup & {
      boundMs?: number
      deadline?: RenderDeadline
      slots?: PreparedSlots
    },
    body: (tab: Tab) => Promise<T>,
  ): Promise<T> {
    let context: BrowserContext | undefined
    let instance: Browser | undefined
    let crashed = false
    let settled = false
    let stopWatchingBrowser: (() => void) | undefined
    const measureSlots = setup.slots && setup.slots.marked.size > 0 ? setup.slots : undefined
    try {
      return await withinBound(
        setup.deadline?.remaining() ?? setup.boundMs ?? RENDER_BOUND_MS,
        (async () => {
          const browser = await keeper.browser().catch((error) => Promise.reject(relaunchUnavailable(options.executablePath, error)))
          instance = browser
          return await raceBrowserDisconnect(
            browser,
            settled,
            (stop) => {
              stopWatchingBrowser = stop
            },
            () =>
              renderInBrowserTab(
                browser,
                setup,
                measureSlots,
                {
                  settled: () => settled,
                  opened: (opened) => {
                    context = opened
                  },
                  crashed: () => {
                    crashed = true
                  },
                },
                body,
              ),
          )
        })(),
      )
    } catch (error) {
      throw renderFailure({ crashed, disconnected: instance ? !instance.isConnected() : false, closed, heapMb }, error)
    } finally {
      settled = true
      stopWatchingBrowser?.()
      await context?.close().catch(() => {})
    }
  }
  const finishWithBrowser = (
    pdf: Uint8Array,
    options: Parameters<typeof finishPdfWithBrowser>[1],
    deadline?: RenderDeadline,
    progress?: Parameters<typeof finishPdfWithBrowser>[4],
  ) => finishPdfWithBrowser(pdf, options, withTab, deadline, progress)
  const renderer: Renderer = {
    mergePdfs: createMergePdfsOperation(acquire, release, RENDER_BOUND_MS),
    async stampPdf(bytes, opts = {}) {
      const parsedOptions = parseRenderCallOptions('stampPdf', opts)
      return withinRenderPermit(parsedOptions.boundMs ?? RENDER_BOUND_MS, acquire, release, async (deadline) => {
        const output = await stampReceivedPdf(bytes, parsedOptions, deadline, withTab)
        return protectPdf(output, parsedOptions, deadline)
      })
    },
    async bookPdf(input, opts = {}) {
      const parsedOptions = parseRenderCallOptions('bookPdf', opts)
      return withinRenderPermit(parsedOptions.boundMs ?? RENDER_BOUND_MS, acquire, release, async (deadline) => {
        const {
          book,
          options,
          fontCss: resolvedFontCss,
          fontFailures,
          established,
          preflight,
        } = await prepareRenderBook(input, parsedOptions, deadline.signal)
        const seededOptions = { ...options, preflight: withPreflightSeed(options.preflight, preflight) }
        const watermarkCopies = watermarkCopyStamper(parsedOptions, resolvedFontCss, deadline, withTab)
        const progress = renderProgressReporter(
          parsedOptions.progress,
          renderProgressStages({ compose: book.mode === 'paginated', set: true, finish: true }),
        )
        const output = await renderBrowserBookPdf(
          book,
          seededOptions,
          resolvedFontCss,
          {
            render: (setup, pdf, pageWidth, part) =>
              withTab({ ...setup, deadline }, (tab) => printBookPartWithPlacedPdf(tab, pdf, pageWidth, part, options)),
            withTab: (setup, body) => withTab({ ...setup, deadline }, body),
            fontFaces: (options) => fontFaces(options.fonts, options.origins),
            finish: (pdf, options) => finishWithBrowser(pdf, options, deadline, progress),
            watermark: parsedOptions.watermark
              ? async (pdf, pages) => {
                  const [watermarked] = await watermarkCopies.stamp([watermarkPartFromFacts(pdf, pages)])
                  return watermarked as Uint8Array
                }
              : undefined,
            fontFailures,
            progress,
          },
          established.day,
        )
        watermarkCopies.validate()
        return protectPdf(output, parsedOptions, deadline)
      })
    },
    async bookPlan(input, opts = {}) {
      opts = parseRenderCallOptions('bookPlan', opts)
      return withinRenderPermit(opts.boundMs ?? RENDER_BOUND_MS, acquire, release, async (deadline) => {
        const { book, options, fontCss: resolvedFontCss, fontFailures, established } = await prepareRenderBook(input, opts, deadline.signal)
        const progress = renderProgressReporter(opts.progress, renderProgressStages({ compose: true }))
        return renderBrowserBookPlan(
          book,
          { ...options, fontFailures },
          `${resolvedFontCss}${fontFaces(options.fonts, options.origins)}`,
          (setup, body) => withTab({ ...setup, deadline }, body),
          established.day,
          progress,
        )
      })
    },
    async pagePdf(input, opts = {}) {
      const parsedOptions = parseRenderCallOptions('pagePdf', opts ?? {})
      return withinRenderPermit(parsedOptions.boundMs ?? RENDER_BOUND_MS, acquire, release, async (deadline) => {
        const overflows: OverflowEntry[] = []
        const prepared = await prepareRenderedPage(input, parsedOptions, parsedOptions.motifs, deadline.signal, 'print')
        const stages = renderProgressStages({
          compose: Boolean(prepared.page.printedPages),
          set: true,
          impose: Boolean(prepared.page.imposition),
          finish: true,
        })
        const progress = renderProgressReporter(parsedOptions.progress, stages)
        const watermarkCopies = watermarkCopyStamper(parsedOptions, prepared.fontCss, deadline, withTab)
        const bytes = await renderSlotCopyPdfs(parsedOptions.slots, async (copySlots, copyIndex) => {
          const progressInput = parsedOptions.slots?.fills ? copyIndex : undefined
          const effectiveSlots = effectiveCopySlots(parsedOptions.slots, copySlots, prepared.established.slots)
          const pageWithDay = fillPageAsOfBindings(prepared.page, prepared.established.day)
          const { value: page, slots } = await filledPage(pageWithDay, effectiveSlots, deadline.signal)
          const resolvedLayoutScripts = await resolveRenderLayoutScripts(printedPageAuthorHtml(page))
          const printed = await renderPagePdf(
            page,
            slots,
            { ...prepared.options, limits: innerLimits(prepared.options.limits), press: undefined, overflow: undefined },
            { withTab },
            undefined,
            deadline,
            prepared.fontCss,
            prepared.fontFailures,
            resolvedLayoutScripts,
            Boolean(parsedOptions.watermark),
            pagesTagged([isPrintedHtmlPage(page)], false),
            composeProgressReport(progress, progressInput),
          )
          progress.report('set', 1, 1, progressInput)
          if (printed.overflow) overflows.push(printed.overflow)
          const [watermarked] = await watermarkCopies.stamp([{ ...printed, page }])
          if (!page.imposition) return watermarked as Uint8Array
          return composePrintedImpositionPdf(
            [{ page, bytes: watermarked as Uint8Array, name: 'The composed printed page' }],
            page.imposition,
            {
              marks: (omittedMarks) => parsedOptions.marks?.report?.({ omittedMarks }),
              progress: (done, total) => progress.report('impose', done, total, progressInput),
            },
          )
        })
        watermarkCopies.validate()
        const output = await withDocumentMetadata(
          await finishWithBrowser(await addPdfOutline(bytes, prepared.outlineSource), prepared.options, deadline, progress),
          parsedOptions.metadata,
          outputDate([prepared.established.day]),
          printedPageDirection(prepared.page),
        )
        if (overflows.length) parsedOptions.overflow?.report?.({ entries: overflows })
        return protectPdf(await enforce(output, parsedOptions.limits), parsedOptions, deadline)
      })
    },
    async pageImage(input, opts = {}) {
      const parsedOptions = parseRenderCallOptions('pageImage', opts)
      return withinRenderPermit(parsedOptions.boundMs ?? RENDER_BOUND_MS, acquire, release, async (deadline) => {
        const prepared = await prepareRenderedPage(input, parsedOptions, parsedOptions.motifs, deadline.signal, 'screen')
        return renderPreparedPageImage(prepared, parsedOptions, deadline, withTab)
      })
    },
    async coverImage(input, opts) {
      const parsedOptions = parseRenderCallOptions('coverImage', opts)
      const page = resolveEdition(parseDocument(input.page, { newId: parsedOptions.newId }), parsedOptions.edition)
      const cover = Cover.parse({ ...input, page })
      const plan = coverImagePlan(cover, opts)
      const { width: _width, ...coverOptions } = parsedOptions
      const options = { ...coverOptions, format: plan.options.format, scale: plan.options.scale }
      return await withinRenderPermit(options.boundMs ?? RENDER_BOUND_MS, acquire, release, async (deadline) => {
        const established = await resolveRenderDayContext(cover.page, options, deadline.signal)
        const prepared = await prepareRenderedPageValue(cover.page, options, options.motifs, deadline.signal, established, 'screen')
        return renderPreparedPageImage(prepared, options, deadline, withTab, surfacePreflight(options.preflight, 1))
      })
    },
    async pagesPdf(inputs, opts = {}) {
      const parsedOptions = parseRenderCallOptions('pagesPdf', opts ?? {})
      return withinRenderPermit(parsedOptions.boundMs ?? RENDER_BOUND_MS, acquire, release, (deadline) =>
        renderPagesPdfOperation(inputs, parsedOptions, deadline, withTab, protectPdf),
      )
    },

    async deckPdf(input, opts = {}) {
      const options = parseRenderCallOptions('deckPdf', opts)
      return withinRenderPermit(options.boundMs ?? RENDER_BOUND_MS, acquire, release, async (deadline) => {
        const deck = await resolveRenderDeck(input, options.newId, options.brandSource, deadline.signal, options.edition)
        const established = await resolveRenderDayContext(deck, options, deadline.signal)
        enforceDeckLimits(deck, options.limits)
        const progress = renderProgressReporter(
          options.progress,
          renderProgressStages({ set: true, impose: Boolean(options.imposition), finish: true }),
        )
        const watermarkCopies = watermarkCopyStamper(options, '', deadline, withTab)
        const copyCount = options.slots?.fills?.length ?? 1
        const bytes = await renderSlotCopyPdfs(options.slots, async (copySlots, copyIndex) => {
          const copyProgress = slotCopyProgress(progress, copyIndex, copyCount)
          const effectiveSlots = effectiveCopySlots(options.slots, copySlots, established.slots)
          const { value: prepared, slots } = await fillDeckForDay(deck, established.day, effectiveSlots, deadline.signal)
          const htmlSlides = prepared.slides
            .map((slide) => ('kind' in slide.content && slide.content.kind === 'html' ? slide.content.html : ''))
            .join('')
          const resolvedLayoutScripts = await resolveRenderLayoutScripts(htmlSlides)
          return renderDeckPdf(
            prepared,
            { ...options, limits: copyLimits(options.limits, options.slots), press: undefined },
            {
              renderPdf: (setup, pdf, frames) =>
                withTab(
                  {
                    ...setup,
                    slots: slotsForDocument(
                      slots,
                      frames.map((frame) => [frame]),
                    ),
                    readiness: renderReadiness('refuse', false),
                    deadline,
                  },
                  (tab) => pdfWithBackdropRasters(tab, pdf, options.effects),
                ),
              fontFaces: (options) => fontFaces(options.fonts, options.origins),
              finish: async (pdf) => pdf,
              watermark: options.watermark ? watermarkCopies.stamp : undefined,
              signal: deadline.signal,
              progress: copyProgress,
            },
            established.day,
            resolvedLayoutScripts,
          )
        })
        watermarkCopies.validate()
        const output = await withDocumentMetadata(
          await finishWithBrowser(bytes, options, deadline, progress),
          undefined,
          outputDate([established.day]),
        )
        return protectPdf(output, options, deadline)
      })
    },

    async deckVideo(input, opts) {
      const renderOptions = parseRenderCallOptions('deckVideo', opts)
      return withinRenderPermit(renderOptions.boundMs ?? RENDER_BOUND_MS, acquire, release, async (deadline) => {
        const signal = renderOptions.signal ? AbortSignal.any([renderOptions.signal, deadline.signal]) : deadline.signal
        const deck = await resolveRenderDeck(
          input,
          deckVideoNewId(input, renderOptions.newId),
          renderOptions.brandSource,
          signal,
          renderOptions.edition,
        )
        const parsed = prepareDeckVideoOptions(deck, renderOptions)
        enforceDeckLimits(deck, parsed.limits)
        const established = await resolveRenderDayContext(deck, parsed, signal)
        const { value: filled } = await fillDeckForDay(deck, established.day, established.slots, signal)
        const prepared = await resolveDeckMedia(filled, parsed.placements, 'screen', signal, established.day)
        const resolvedFonts = await resolveDeckFonts(prepared, parsed, signal)
        const resolvedFontCss = `${resolvedFonts.fontCss}${fontFaces(parsed.fonts, parsed.origins)}`
        return renderDeckVideo(
          prepared,
          {
            ...parsed,
            frameCss: `${resolvedFontCss}${parsed.css ?? ''}`,
            fontCss: resolvedFontCss,
            fontFailures: resolvedFonts.fontFailures,
            day: established.day,
          },
          options.ffmpegPath,
          withTab,
          deadline,
        )
      })
    },

    async slideImage(input, index, opts = {}) {
      const options = parseRenderCallOptions('slideImage', opts)
      return withinRenderPermit(options.boundMs ?? RENDER_BOUND_MS, acquire, release, async (deadline) => {
        const deck = await resolveRenderDeck(input, options.newId, options.brandSource, deadline.signal, options.edition)
        const established = await resolveRenderDayContext(deck, options, deadline.signal)
        enforceDeckLimits(deck, options.limits)
        return renderSlideImage(deck, index, options, { withTab, layoutScripts: resolveRenderLayoutScripts }, deadline, established)
      })
    },

    async proofImage(input, opts) {
      opts = parseRenderCallOptions('proofImage', opts)
      if (!(opts.profile instanceof Uint8Array)) {
        throw new RenderRefusedError(
          'proofImage profile needs to be a Uint8Array; pass profile bytes as a Uint8Array to clear this refusal.',
        )
      }
      const proofOptions = { ...opts, profile: opts.profile }
      return withinRenderPermit(RENDER_BOUND_MS, acquire, release, (deadline) =>
        withTab(
          {
            viewport: { width: 1, height: 1 },
            scripts: true,
            html: '<!doctype html>',
            readiness: renderReadiness('refuse', false),
            deadline,
          },
          (tab) => proofRasterImage(tab, input, proofOptions),
        ),
      )
    },
    pdfPageImage: createPdfPageImageOperation(acquire, release, withTab),
    async close() {
      closed = true
      queue.close()
      await protectPdf.dispose()
      await keeper.close()
    },
  }
  return renderer
}

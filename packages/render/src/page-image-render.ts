import { fillPageAsOfBindings, printedPageAuthorHtml, printedPageDirection } from '@segnavia/html'
import { fontLoadSetup, type TabRunner } from './browser-tab.ts'
import { captureImage } from './capture-image.ts'
import { RenderRefusedError } from './errors.ts'
import { enforceImageBytes } from './image-bytes.ts'
import { imageWatermarkPage, injectImageWatermark, printedImageTrim, selectedImageWatermarkMarkup } from './image-watermark.ts'
import { assetSetup } from './options.ts'
import { outputDate } from './output-date.ts'
import type { prepareRenderedPage } from './page-document.ts'
import { pageFontFacts } from './page-render.ts'
import { contentHeight, pageViewport } from './page-viewport.ts'
import type { SurfacePreflight } from './preflight.ts'
import { awaitPrintedPageComposition, renderedPageDocument } from './printed-page-render.ts'
import { composeProgressReport, renderProgressReporter, renderProgressStages } from './progress.ts'
import { proofCapturedImage, proofCaptureOptions } from './proof-image.ts'
import type { RenderDeadline } from './render-deadline.ts'
import { resolveRenderLayoutScripts } from './render-layout-scripts.ts'
import { renderReadiness } from './render-readiness.ts'
import type { ParsedPageImageOptions } from './renderer.ts'
import { filledPage } from './slot-fill.ts'
import { stampImage } from './stamp-image.ts'

export async function renderPreparedPageImage(
  prepared: Awaited<ReturnType<typeof prepareRenderedPage>>,
  opts: ParsedPageImageOptions,
  deadline: RenderDeadline,
  withTab: TabRunner,
  surfacePreflight?: SurfacePreflight,
): Promise<Uint8Array> {
  const pageWithDay = fillPageAsOfBindings(prepared.page, prepared.established.day)
  const { value: page, slots } = await filledPage(pageWithDay, prepared.established.slots, deadline.signal)
  if (!page.printedPages && opts.page !== undefined && opts.page > 1) {
    throw new RenderRefusedError(
      `pageImage page ${opts.page} is beyond this page's 1 page; pass page 1 or omit page to clear this refusal.`,
    )
  }
  const plainPagePreflight = page.printedPages ? undefined : surfacePreflight
  const pageHtml = printedPageAuthorHtml(page)
  const resolvedLayoutScripts = await resolveRenderLayoutScripts(pageHtml)
  const { grows, ...viewport } = pageViewport(page, opts.width, opts.pageWidths)
  const imagePage = opts.page ?? 1
  const progress = renderProgressReporter(
    opts.progress,
    renderProgressStages({ compose: Boolean(page.printedPages), set: true, finish: true }),
  )
  const output = await withTab(
    {
      viewport,
      scripts: true,
      slots,
      scale: opts.scale,
      html: renderedPageDocument(
        page,
        plainPagePreflight ? { ...prepared.options, preflight: undefined } : prepared.options,
        false,
        prepared.fontCss,
        prepared.fontFailures,
        resolvedLayoutScripts,
        opts.page,
      ),
      readiness: renderReadiness(page.scripts, opts.waitForPageReady !== false, resolvedLayoutScripts.length > 0),
      boundMs: opts.boundMs,
      deadline,
      beforeOutput: opts.beforeOutput,
      progressReport: composeProgressReport(progress),
      ...assetSetup(opts),
      ...fontLoadSetup(prepared.fontFailures, opts.fontLoad?.report),
      preflightReport: plainPagePreflight?.capture(),
    },
    async (tab) => {
      await awaitPrintedPageComposition(tab, page, plainPagePreflight ? undefined : prepared.options.preflight)
      const captureViewport = grows ? { ...viewport, height: await contentHeight(tab) } : viewport
      plainPagePreflight?.complete()
      const fontFamily = opts.watermark ? (await pageFontFacts(tab, Boolean(page.printedPages))).fontFamily : undefined
      const watermark = selectedImageWatermarkMarkup(
        opts.watermark,
        imagePage,
        imageWatermarkPage({
          viewport: captureViewport,
          direction: printedPageDirection(page),
          ...(page.lang ? { lang: page.lang } : {}),
          ...(fontFamily ? { fontFamily } : {}),
          ...(page.print ? { trim: printedImageTrim(page.print) } : {}),
        }),
      )
      if (watermark) await injectImageWatermark(tab, watermark, { scripts: true, origins: opts.origins })
      const captured = await captureImage(tab, proofCaptureOptions(prepared.options), false)
      progress.report('set', 1, 1)
      const image = await proofCapturedImage(tab, captured, prepared.options)
      const stamped = stampImage(image, outputDate([prepared.established.day]))
      return enforceImageBytes(stamped, opts.limits?.bytes)
    },
  )
  progress.report('finish', 1, 1)
  return output
}

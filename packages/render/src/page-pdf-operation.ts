import type { PageList, PageOrPrintedInput } from '@segnavia/format'
import { fillPageAsOfBindings, isPrintedHtmlPage, printedPageAuthorHtml, printedPageDirection } from '@segnavia/html'
import type { TabRunner } from './browser-tab.ts'
import { withDocumentMetadata } from './document-metadata.ts'
import type { OverflowEntry } from './options.ts'
import { outputDate } from './output-date.ts'
import { prepareRenderedPage } from './page-document.ts'
import { refusePageListOnPlainPage } from './page-list-input.ts'
import { innerPagePdfOptions } from './page-pdf-options.ts'
import { pagePdfImpositionProgress, pagePdfProgressStages } from './page-pdf-progress.ts'
import { renderPagePdf } from './page-render.ts'
import { imposePagePdf } from './pages-pdf-printed-imposition.ts'
import { enforce } from './pdf-finish.ts'
import { finishPdfWithBrowser } from './pdf-output.ts'
import { pagesTagged } from './pdf-tagging.ts'
import { composeProgressReport, renderProgressReporter, renderProgressStages } from './progress.ts'
import type { ProtectPdf } from './protect-pdf.ts'
import { parseRenderCallOptions } from './render-call-options.ts'
import { type RenderDeadline, withinRenderPermit } from './render-deadline.ts'
import { resolveRenderLayoutScripts } from './render-layout-scripts.ts'
import { type PagePdfOptions, type ParsedPagePdfOptions, RENDER_BOUND_MS } from './renderer.ts'
import { effectiveCopySlots, renderSlotCopyPdfs } from './slot-copies.ts'
import { filledPage } from './slot-fill.ts'
import { watermarkCopyStamper } from './watermark-stamp.ts'

interface PagePdfOperationServices {
  acquire(): Promise<void>
  release(): void
  withTab: TabRunner
  protectPdf: ProtectPdf
}

interface PagePdfCopyContext {
  parsedOptions: ParsedPagePdfOptions
  prepared: Awaited<ReturnType<typeof prepareRenderedPage>>
  progress: ReturnType<typeof renderProgressReporter>
  watermarkCopies: ReturnType<typeof watermarkCopyStamper>
  deadline: RenderDeadline
  services: PagePdfOperationServices
  overflows: OverflowEntry[]
}

export function refusePagePdfPageList(page: { printedPages?: unknown }, pageList: PageList | undefined): void {
  refusePageListOnPlainPage(page, pageList)
}

function pagePdfCopyRenderer(context: PagePdfCopyContext) {
  return async (copySlots: Parameters<typeof effectiveCopySlots>[1], copyIndex: number): Promise<Uint8Array> => {
    const { parsedOptions, prepared, progress, watermarkCopies, deadline, services, overflows } = context
    const progressInput = parsedOptions.slots?.fills ? copyIndex : undefined
    const effectiveSlots = effectiveCopySlots(parsedOptions.slots, copySlots, prepared.established.slots)
    const pageWithDay = fillPageAsOfBindings(prepared.page, prepared.established.day)
    const { value: page, slots } = await filledPage(pageWithDay, effectiveSlots, deadline.signal)
    const resolvedLayoutScripts = await resolveRenderLayoutScripts(printedPageAuthorHtml(page))
    const printed = await renderPagePdf(
      page,
      slots,
      innerPagePdfOptions(prepared.options, parsedOptions.pageList),
      { withTab: services.withTab },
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
    return imposePagePdf(
      page,
      watermarked,
      { ...parsedOptions, ...(prepared.outlineSource ? { outlineSource: prepared.outlineSource } : {}) },
      pagePdfImpositionProgress(progress, progressInput),
    )
  }
}

export async function renderPagePdfOperation(
  input: PageOrPrintedInput,
  opts: PagePdfOptions | undefined,
  services: PagePdfOperationServices,
): Promise<Uint8Array> {
  const parsedOptions = parseRenderCallOptions('pagePdf', opts ?? {})
  const acquire = () => services.acquire()
  const release = () => {
    services.release()
  }
  return withinRenderPermit(parsedOptions.boundMs ?? RENDER_BOUND_MS, acquire, release, async (deadline) => {
    const overflows: OverflowEntry[] = []
    const prepared = await prepareRenderedPage(input, parsedOptions, parsedOptions.motifs, deadline.signal, 'print')
    refusePagePdfPageList(prepared.page, parsedOptions.pageList)
    const progress = renderProgressReporter(parsedOptions.progress, renderProgressStages(pagePdfProgressStages(prepared.page)))
    const watermarkCopies = watermarkCopyStamper(parsedOptions, prepared.fontCss, deadline, services.withTab)
    const copyContext = { parsedOptions, prepared, progress, watermarkCopies, deadline, services, overflows }
    const bytes = await renderSlotCopyPdfs(parsedOptions.slots, pagePdfCopyRenderer(copyContext))
    watermarkCopies.validate()
    const output = await withDocumentMetadata(
      await finishPdfWithBrowser(bytes, prepared.options, services.withTab, deadline, progress),
      parsedOptions.metadata,
      outputDate([prepared.established.day]),
      printedPageDirection(prepared.page),
    )
    if (overflows.length) parsedOptions.overflow?.report?.({ entries: overflows })
    return services.protectPdf(await enforce(output, parsedOptions.limits), parsedOptions, deadline)
  })
}

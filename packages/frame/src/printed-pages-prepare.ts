import { type BrandSource, type Document, pageOrPrintedFromDocument, resolveBrand, type SlotsOptions } from '@segnavia/format'
import { type captureAsOfLoad, dispatchAsof } from './as-of-element.ts'
import { resolvePageDayLoad } from './as-of-slots.ts'
import { PRINTED_SLOT_REFUSAL } from './page-printed.ts'
import { type PreparedPrintedPages, type PreparePrintedPagesOptions, preparePrintedPages } from './printed-pages-load.ts'
import { fillsSlotValues } from './slot-render.ts'

interface PrintedPagesPrepareOptions {
  signal: AbortSignal
  brandSource?: BrandSource
  asOf: ReturnType<typeof captureAsOfLoad>
  slots?: SlotsOptions
  prepare: Omit<PreparePrintedPagesOptions, 'signal' | 'day' | 'report'>
  report: PreparePrintedPagesOptions['report']
  active(): boolean
  dayTarget: EventTarget
}

export async function preparePrintedPagesDocument(
  document: Document,
  options: PrintedPagesPrepareOptions,
): Promise<PreparedPrintedPages | undefined> {
  const brand = document.brand === undefined ? undefined : await resolveBrand(document, options.brandSource, options.signal)
  const source = pageOrPrintedFromDocument(document, brand)
  if (fillsSlotValues(source.slots, options.slots)) throw new Error(PRINTED_SLOT_REFUSAL)
  const established = await Promise.resolve(resolvePageDayLoad(source, options.asOf, options.slots, options.signal))
  if (options.signal.aborted || !options.active()) return undefined
  dispatchAsof(options.dayTarget, established.day)
  const prepared = await preparePrintedPages(source, {
    ...options.prepare,
    signal: options.signal,
    day: established.day,
    report: options.report,
  })
  return prepared
}

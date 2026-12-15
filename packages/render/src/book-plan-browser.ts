import { type AsOfDay, type Book, type FontFailure, type Plan, resolveLimits } from '@segnavia/format'
import type { LoadedLayoutScript } from '@segnavia/frame/layout'
import { bookDocument, type PreparedSlots } from '@segnavia/html'
import type { Page as Tab } from 'playwright-core'
import { type ComposedBookPlan, composedBookPlanFromTab } from './book-plan-tab.ts'
import type { TabRunner } from './browser-tab.ts'
import { RenderRefusedError } from './errors.ts'
import type { RenderProgressReporter } from './progress.ts'
import { resolveRenderLayoutScripts } from './render-layout-scripts.ts'
import type { BookPlanOptions } from './renderer.ts'
import { slotsForDocument } from './slot-document.ts'
import { bookSlotFrames, fillBookForDay } from './slot-fill.ts'

type PlanOptions = BookPlanOptions & { fontFailures?: FontFailure[]; plan?: Plan }
type TabSetup = Parameters<TabRunner>[0]

export interface BrowserBookPlanServices {
  srcdoc(book: Book, options: BookPlanOptions & { plan?: Plan }, fontCss: string, layouts: readonly LoadedLayoutScript[]): string
  setup(book: Book, html: string, slots: PreparedSlots, options: BookPlanOptions, progress?: RenderProgressReporter): TabSetup
  awaitComposition(tab: Tab): Promise<void>
  fontLoad(options: BookPlanOptions & { fontFailures?: FontFailure[] }): object
}

interface BrowserBookPlanInput {
  input: Book
  options: PlanOptions
  fontCss: string
  withTab: TabRunner
  day: AsOfDay
  progress: RenderProgressReporter | undefined
  services: BrowserBookPlanServices
}

export async function browserBookPlanDetails(details: BrowserBookPlanInput): Promise<ComposedBookPlan> {
  const { input, options, fontCss, withTab, day, progress, services } = details
  if (input.mode !== 'paginated')
    throw new RenderRefusedError('bookPlan needs a paginated book; set mode to paginated to clear this refusal')
  const { value: book, slots } = await fillBookForDay(input, day, options.slots)
  if (!book.page) throw new RenderRefusedError('Printing a book needs page; set page before calling bookPlan.')
  const layouts = await resolveRenderLayoutScripts(bookDocument(book).html)
  const srcdoc = services.srcdoc(book, options, fontCss, layouts)
  return withTab(
    {
      ...services.setup(book, srcdoc, slotsForDocument(slots, [bookSlotFrames(book).all]), options, progress),
      ...services.fontLoad(options),
    },
    async (tab) => {
      await services.awaitComposition(tab)
      return composedBookPlanFromTab(tab, resolveLimits(book.limits, options.limits))
    },
  )
}

import { type AsOfDay, type Book, type FontFailure, type Plan, resolveLimits } from '@segnavia/format'
import { bookDocument } from '@segnavia/html'
import { composedPlanFromTab } from './book-plan-tab.ts'
import { awaitBookComposition, paginatedPrintSetup } from './book-tab-setup.ts'
import type { TabRunner } from './browser-tab.ts'
import { RenderRefusedError } from './errors.ts'
import type { RenderProgressReporter } from './progress.ts'
import { resolveRenderLayoutScripts } from './render-layout-scripts.ts'
import type { BookPlanOptions } from './renderer.ts'
import { slotsForDocument } from './slot-document.ts'
import { bookSlotFrames, fillBookForDay } from './slot-fill.ts'

interface BrowserBookPlanInput {
  input: Book
  options: BookPlanOptions & { fontFailures?: FontFailure[] }
  fontCss: string
  withTab: TabRunner
  day: AsOfDay
  progress: RenderProgressReporter | undefined
}

export async function browserBookPlan(details: BrowserBookPlanInput): Promise<Plan> {
  const { input, options, fontCss, withTab, day, progress } = details
  if (input.mode !== 'paginated')
    throw new RenderRefusedError('bookPlan needs a paginated book; set mode to paginated to clear this refusal')
  const { value: book, slots } = await fillBookForDay(input, day, options.slots)
  if (!book.page) throw new RenderRefusedError('Printing a book needs page; set page before calling bookPlan.')
  const layouts = await resolveRenderLayoutScripts(bookDocument(book).html)
  return withTab(
    paginatedPrintSetup({
      book,
      slots: slotsForDocument(slots, [bookSlotFrames(book).all]),
      options,
      fontCss,
      layouts,
      fontFailures: options.fontFailures ?? [],
      progress,
    }),
    async (tab) => {
      await awaitBookComposition(tab)
      return composedPlanFromTab(tab, resolveLimits(book.limits, options.limits))
    },
  )
}

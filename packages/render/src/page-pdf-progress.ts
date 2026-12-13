import { documentImposition } from '@segnavia/format'
import type { HtmlPage, PrintedHtmlPage } from '@segnavia/html'
import type { RenderProgressReporter, RenderStageFacts } from './progress.ts'

export function pagePdfProgressStages(page: HtmlPage | PrintedHtmlPage): RenderStageFacts {
  return {
    compose: Boolean(page.printedPages),
    set: true,
    impose: Boolean(documentImposition([page], undefined)),
    finish: true,
  }
}

export function pagePdfImpositionProgress(
  progress: RenderProgressReporter,
  input: number | undefined,
): (done: number, total: number) => void {
  return (done, total) => {
    progress.report('impose', done, total, input)
  }
}

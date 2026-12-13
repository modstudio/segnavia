import type { PageList } from '@segnavia/format'
import { RenderRefusedError } from './errors.ts'

export function refusePageListOnPlainPage(page: { printedPages?: unknown }, pageList: PageList | undefined): void {
  if (!pageList || page.printedPages) return
  throw new RenderRefusedError(
    'pageList applies only to a page with printedPages; remove pageList or add printedPages to clear this refusal.',
  )
}

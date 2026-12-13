import { PageList, type PageOrPrintedInput } from '@segnavia/format'
import { RenderRefusedError } from './errors.ts'
import type { PagesPdfInput } from './renderer.ts'

export interface ParsedPagesPdfInput {
  page: PageOrPrintedInput
  pageList?: PageList
  id?: string
}

function wrappedInput(input: PageOrPrintedInput | PagesPdfInput): input is PagesPdfInput {
  return 'page' in input && !('kind' in input)
}

export function parsePagesPdfPageLists(inputs: readonly (PageOrPrintedInput | PagesPdfInput)[]): ParsedPagesPdfInput[] {
  return inputs.map((input, index) => {
    if (!wrappedInput(input)) return { page: input, ...(typeof input.id === 'string' ? { id: input.id } : {}) }
    if (input.pageList === undefined) {
      return { page: input.page, ...(typeof input.page.id === 'string' ? { id: input.page.id } : {}) }
    }
    const parsed = PageList.safeParse(input.pageList)
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      const path = issue?.path.length ? `.${issue.path.map(String).join('.')}` : ''
      throw new RenderRefusedError(
        `pagesPdf input ${String(index + 1)} pageList${path} is invalid; ` +
          'pass a PageList saved from composition, or omit pageList, to clear this refusal.',
      )
    }
    return {
      page: input.page,
      pageList: parsed.data,
      ...(typeof input.page.id === 'string' ? { id: input.page.id } : {}),
    }
  })
}

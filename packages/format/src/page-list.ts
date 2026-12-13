import { z } from 'zod'
import { PREFLIGHT_BLOCK_LIMIT, PREFLIGHT_PAGES_LIMIT, type PreflightFacts } from './preflight-report-bounds.ts'

export const PAGE_LIST_VERSION = 1 as const

export const PageList = z.object({
  version: z.literal(PAGE_LIST_VERSION),
  pages: z
    .array(
      z.object({
        first: z.string().max(PREFLIGHT_BLOCK_LIMIT),
        last: z.string().max(PREFLIGHT_BLOCK_LIMIT),
      }),
    )
    .max(PREFLIGHT_PAGES_LIMIT),
})
export type PageList = z.infer<typeof PageList>

export function pageListFromFacts(facts: Pick<PreflightFacts, 'pages'>): PageList {
  const pages = facts.pages.map((page, index) => {
    if (page.first === undefined || page.last === undefined) {
      throw new Error(
        `Page ${String(index + 1)} has no marked range; mark the content at both page edges with data-segnavia-id to clear this refusal.`,
      )
    }
    return { first: page.first, last: page.last }
  })
  return PageList.parse({ version: PAGE_LIST_VERSION, pages })
}

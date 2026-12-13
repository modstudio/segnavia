import type { Measurements, PageList, PlanPage } from '@segnavia/format'
import { pageMarkRange } from './page-mark-range.ts'

export function pageListRemedy(): string {
  return 'Preview again and save a new page list, or render without pageList, to clear this refusal.'
}

export function pageListPlanRefusal(
  pageList: PageList | undefined,
  flows: Measurements['flows'],
  pages: Pick<PlanPage, 'windows'>[],
): string | undefined {
  if (!pageList) return undefined
  const compared = Math.min(pageList.pages.length, pages.length)
  for (let index = 0; index < compared; index += 1) {
    const expected = pageList.pages[index]
    const page = pages[index]
    const actual = page ? pageMarkRange(flows, page) : undefined
    if (!expected || !actual) continue
    if (actual.first !== expected.first) {
      return (
        `Page ${String(index + 1)} starts at ${JSON.stringify(actual.first ?? 'no marked content')}, ` +
        `but the page list expects ${JSON.stringify(expected.first)}. ${pageListRemedy()}`
      )
    }
    if (actual.last !== expected.last) {
      return (
        `Page ${String(index + 1)} (${expected.first} to ${expected.last}) no longer fits on one page under the saved breaks; ` +
        `it ends at ${JSON.stringify(actual.last ?? 'no marked content')}. ${pageListRemedy()}`
      )
    }
  }
  if (pages.length > pageList.pages.length) {
    const page = Math.max(1, pageList.pages.length + 1)
    return `Page ${String(page)} has content past the page list's last saved mark. ${pageListRemedy()}`
  }
  if (pages.length < pageList.pages.length) {
    return `Page ${String(pages.length + 1)} from the page list has no composed page. ${pageListRemedy()}`
  }
  return undefined
}

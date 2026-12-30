import { BOOK_PARENT_NAMES, FLOWING_PARENT_RULES, type ParentRules } from '@segnavia/format'
import { IDML_NONE_MASTER, type PageRole } from './master-chain.ts'
import type { MasterMapping } from './masters.ts'
import type { IdmlModel } from './model.ts'
import type { ReportCollector } from './report.ts'
import type { IdmlPage } from './types.ts'

export interface PageUse {
  page: IdmlPage
  ordinal: number
}

export interface StoryOpening {
  page: IdmlPage
  role: PageRole
}

export function roleFor(page: IdmlPage, rtl: boolean, ordinal?: number): PageRole {
  if (!page.side || page.side === 'single') return (ordinal ?? 0) % 2 === 0 ? 'recto' : 'verso'
  return page.side === (rtl ? 'left' : 'right') ? 'recto' : 'verso'
}

/** The body pages in reading order; a page's ordinal is its place here. */
export function documentPages(model: IdmlModel): IdmlPage[] {
  return model.spreads.flatMap((spread) => spread.pages)
}

export function storyPageUses(model: IdmlModel): Map<string, PageUse[]> {
  const result = new Map<string, PageUse[]>()
  for (const [ordinal, page] of documentPages(model).entries()) {
    for (const story of page.stories) result.set(story, [...(result.get(story) ?? []), { page, ordinal }])
  }
  return result
}

export function openingPage(story: string, model: IdmlModel, pages: Map<string, PageUse[]>): StoryOpening | undefined {
  const rtl = model.preferences.binding === 'right-to-left'
  const first = pages.get(story)?.[0]
  return first ? { page: first.page, role: roleFor(first.page, rtl, first.ordinal) } : undefined
}

/** The parent a page takes on the given face, noting whether it carries the page's master visibility. */
export function pageParent(page: IdmlPage, role: PageRole, mapping: MasterMapping): string {
  const parent = mapping.parentFor(page.appliedMaster, role, page.id, page.showMasterItems === false)
  mapping.visibility.judge(page, parent)
  return parent
}

// One parent rule stands for several pages, so master and visibility are chosen together.
function commonParent(
  uses: PageUse[],
  role: PageRole,
  mapping: MasterMapping,
): { parent: string; chosen: string; masters: string[] } | undefined {
  const counts = new Map<string, { master: string; page: IdmlPage; count: number }>()
  for (const { page } of uses) {
    const master = page.appliedMaster ?? IDML_NONE_MASTER
    const hidden = page.showMasterItems === false
    const key = JSON.stringify([master, hidden])
    const entry = counts.get(key) ?? { master, page, count: 0 }
    entry.count += 1
    counts.set(key, entry)
  }
  const top = [...counts.values()].sort((a, b) => b.count - a.count)[0]
  if (!top) return undefined
  const parent = pageParent(top.page, role, mapping)
  return { parent, chosen: top.master, masters: [...new Set([...counts.values()].map((entry) => entry.master))] }
}

export function chapterParents(
  story: string,
  model: IdmlModel,
  pages: Map<string, PageUse[]>,
  mapping: MasterMapping,
  report: ReportCollector,
): ParentRules | undefined {
  const rtl = model.preferences.binding === 'right-to-left'
  const uses = pages.get(story)
  const first = uses?.[0]
  if (!first) return undefined
  const firstRole = roleFor(first.page, rtl, first.ordinal)
  const opener = pageParent(first.page, firstRole, mapping)
  // A reflowed page can take a face no InDesign page of the story had, so that face starts from the first page's master.
  const unpaged = (role: PageRole) => mapping.parentFor(first.page.appliedMaster, role, first.page.id, false)
  const selected: Record<PageRole, string> = { recto: unpaged('recto'), verso: unpaged('verso') }
  for (const role of ['recto', 'verso'] as const) {
    const candidates = uses.slice(1).filter((entry) => roleFor(entry.page, rtl, entry.ordinal) === role)
    const common = commonParent(candidates, role, mapping)
    if (!common) continue
    selected[role] = common.parent
    for (const { page } of candidates) mapping.visibility.judge(page, common.parent)
    const { masters, chosen } = common
    if (masters.length > 1) report.mixedMasterChapters.push({ chapter: story, side: role, masters, chosen })
  }
  const names: Readonly<Record<string, string>> = {
    [BOOK_PARENT_NAMES.opener]: opener,
    [BOOK_PARENT_NAMES.verso]: selected.verso,
    [BOOK_PARENT_NAMES.recto]: selected.recto,
  }
  return FLOWING_PARENT_RULES.map((rule) => ({ ...rule, parent: names[rule.parent] ?? rule.parent }))
}

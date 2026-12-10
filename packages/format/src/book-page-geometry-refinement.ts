import type { z } from 'zod'
import type { BookPage } from './book.ts'
import { resolveBookPageGeometry, sectionPageGeometry } from './book-page-geometry.ts'
import { parentPaperIssues } from './book-parent-geometry-policy.ts'
import { type BookDivisions, bookSections, flowingSection } from './book-section.ts'
import { pageGeometryIssues } from './document-page-geometry-policy.ts'
import { sheetMm } from './paper.ts'
import { effectiveParentRules, FLOWING_PARENT_RULES, type ParentRules, textHoldingParentRules } from './parent-rules.ts'
import { bookParentPages, type ParentPage, textArea } from './printed-pages.ts'
import type { StyleSheet } from './style-sheet.ts'
import { plainText } from './text-run.ts'

interface BookGeometryRefinement extends BookDivisions {
  style?: StyleSheet | undefined
  mode: 'continuous' | 'paginated'
  page?: BookPage | undefined
  parentPages: ParentPage[]
  parentRules?: ParentRules | undefined
}

export function refineNamedPageGeometries(book: BookGeometryRefinement, ctx: z.RefinementCtx): void {
  const declaredNames = Object.keys(book.style?.pageGeometries ?? {})
  const facts = bookSections(book).flatMap((section) => {
    if (!('pageGeometry' in section.entry) || section.entry.pageGeometry === undefined) return []
    const title = plainText(section.entry.title) ?? section.id
    return [
      { label: `${title} (${section.id})`, path: section.path, pageGeometry: section.entry.pageGeometry, declaredNames, mode: book.mode },
    ]
  })
  for (const issue of pageGeometryIssues(facts)) ctx.addIssue({ code: 'custom', ...issue })
}

function refineFlowingParentPageGeometry(
  book: BookGeometryRefinement,
  trim: ReturnType<typeof sheetMm>,
  parents: NonNullable<ReturnType<typeof resolveBookPageGeometry>>['parents'],
  ctx: z.RefinementCtx,
): void {
  bookSections(book)
    .filter(({ entry }) => flowingSection(entry))
    .forEach((section, index) => {
      const { entry: flow, path } = section
      const geometry = sectionPageGeometry(book, section)
      const sectionTrim = geometry?.paper ?? trim
      const sectionParents = geometry?.parents ?? parents
      const byName = new Map(sectionParents.map((parent) => [parent.name, parent]))
      const rules = effectiveParentRules(flow.parentRules, book.parentRules, FLOWING_PARENT_RULES)
      const names = [...new Set(textHoldingParentRules(rules).map((rule) => rule.parent))]
      const widths = names.flatMap((name) => {
        const parent = byName.get(name)
        return parent ? [{ name, width: textArea(parent, sectionTrim).width }] : []
      })
      const label = flow.title === undefined ? `flow ${String(index + 1)}` : plainText(flow.title)
      const fitFacts = names.flatMap((name) => {
        const parent = byName.get(name)
        return parent ? [{ section: label, parent: name, path, paper: sectionTrim, textArea: textArea(parent, sectionTrim) }] : []
      })
      for (const issue of parentPaperIssues(fitFacts)) ctx.addIssue({ code: 'custom', ...issue })
      if (fitFacts.some((fact) => fact.textArea.width <= 0 || fact.textArea.height <= 0)) return
      const first = widths[0]
      const different = widths.find((candidate) => candidate.width !== first?.width)
      if (!first || !different) return
      const message =
        `the ${label} flow uses parent pages "${first.name}" (${String(first.width)}mm) and "${different.name}" (` +
        `${String(different.width)}mm) with different text widths; make the widths equal or split the flow into sections to clear ` +
        `this refusal`
      ctx.addIssue({ code: 'custom', path, message })
    })
}

export function refineParentPageGeometry(book: BookGeometryRefinement, ctx: z.RefinementCtx): void {
  const page = book.page
  if (!page) return
  const trim = sheetMm(page)
  const parents = resolveBookPageGeometry(book)?.parents ?? []
  const defaults = new Set(bookParentPages(page.margin).map((parent) => parent.name))
  for (const parent of parents) {
    const area = textArea(parent, trim)
    const path = defaults.has(parent.name) ? ['page', 'margin'] : ['parentPages']
    if (area.height <= 0) {
      const total = parent.margin.blockStart + parent.margin.blockEnd
      const message =
        `parent page "${parent.name}" has top and bottom margins totaling ${String(total)}mm on paper ${String(trim.height)}mm high; ` +
        `reduce the vertical margins to leave a text area`
      ctx.addIssue({ code: 'custom', path, message })
    }
    if (area.width <= 0) {
      const total = parent.margin.inlineStart + parent.margin.inlineEnd
      const message =
        `parent page "${parent.name}" has inner and outer margins totaling ${String(total)}mm on paper ${String(trim.width)}mm wide; ` +
        `reduce the horizontal margins to leave a text area`
      ctx.addIssue({ code: 'custom', path, message })
    }
  }
  refineFlowingParentPageGeometry(book, trim, parents, ctx)
}

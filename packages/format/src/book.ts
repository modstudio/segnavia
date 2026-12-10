import { z } from 'zod'
import { lineKeyedNoteSeriesIssues, resolvedLineNumberSystem } from './book-note-series.ts'
import { resolveBookPageGeometry, sectionPageGeometry } from './book-page-geometry.ts'
import { parentPaperIssues } from './book-parent-geometry-policy.ts'
import {
  bookParentIssues,
  bookSectionOpensFacts,
  bookSections,
  flowingSection,
  isPart,
  isPlacedSection,
} from './book-section.ts'
import { partDepthIssues, structuralBookIssues } from './book-structure-policy.ts'
import { withoutFields } from './closed-object.ts'
import { pageGeometryIssues } from './document-page-geometry-policy.ts'
import { refineDocumentVariables } from './document-variable-refinement.ts'
import { noteSeriesIssues, resolveNoteSeries } from './note-series.ts'
import { divisionNumbering } from './numbering.ts'
import { sheetMm } from './paper.ts'
import { effectiveParentRules, FLOWING_PARENT_RULES, textHoldingParentRules } from './parent-rules.ts'
import { Placement } from './placement.ts'
import { bookParentPages, textArea } from './printed-pages.ts'
import { sectionNumberingIssues } from './section-numbering-policy.ts'
import { sectionOpensIssues } from './section-opens-policy.ts'
import { structureNumberingIssues } from './structure-numbering-policy.ts'
import { plainText } from './text-run.ts'
import { BookShape } from './book-schema.ts'

export {
  bookPageGeometries,
  bookPageName,
  type ResolvedBookPageGeometry,
  resolveBookPageGeometry,
  sectionPageGeometry,
} from './book-page-geometry.ts'
export { resolveBookPagination } from './book-pagination.ts'
export {
  BookChapterEntry,
  BookContents,
  type BookDivision,
  type BookDivisions,
  BookFrontMatterEntry,
  BookItem,
  BookOpens,
  BookSection,
  type BookSectionEntry,
  BookTemplate,
  bookSectionOpensFacts,
  bookSections,
  Chapter,
  DesignedPage,
  DesignedSection,
  flowingSection,
  isBookContents,
  isChapter,
  isDesignedSection,
  isPart,
  isPlacedSection,
  isTemplatedSection,
  MAX_PART_DEPTH,
  Part,
  PlacedSection,
  REGION_NAME,
  SECTION_BOUNDARY_CLASS,
  TemplatedPage,
  TemplatedSection,
} from './book-section.ts'
export { type StructureNumberSettings, type StructureNumberValue, structureNumbers } from './structure-numbers.ts'
export type { PageGeometry } from './style-sheet.ts'
export {
  BookMode,
  BookPage,
  BookShape,
  BookView,
  BookViewPagination,
  LineNoteSeries,
  type BookMode,
  type BookPage,
  type BookView,
  type BookViewInput,
  type BookViewPagination,
  type LineNoteSeries,
} from './book-schema.ts'
const ValidatedBookShape = BookShape.superRefine((book, ctx) => {
  for (const { entry, path } of bookSections({ ...book, body: book.body ?? book.chapters ?? [] })) {
    if (!isPlacedSection(entry)) continue
    try {
      Placement.parse(entry.placement, 'book')
    } catch (error) {
      ctx.addIssue({ code: 'custom', path: [...path, 'placement'], message: error instanceof Error ? error.message : String(error) })
    }
  }
  for (const issue of lineKeyedNoteSeriesIssues({ lang: book.lang, mode: book.mode, lineNumbers: book.lineNumbers, notes: book.notes })) {
    ctx.addIssue({ code: 'custom', ...issue })
  }
  const seen = new Set<string>()
  book.notes.forEach(({ name }, index) => {
    if (seen.has(name)) {
      ctx.addIssue({
        code: 'custom',
        path: ['notes', index, 'name'],
        message: `note series ${name} is duplicated; give every series a unique name`,
      })
    }
    seen.add(name)
    if (name !== 'footnote' && name !== 'endnote') {
      if (book.notes[index]?.placement === undefined) {
        ctx.addIssue({ code: 'custom', path: ['notes', index, 'placement'], message: `note series ${name} needs placement` })
      }
      if (book.notes[index]?.numbering === undefined) {
        ctx.addIssue({ code: 'custom', path: ['notes', index, 'numbering'], message: `note series ${name} needs numbering` })
      }
    }
  })
})

export const ResolvedBook = ValidatedBookShape.transform((book, ctx) => {
  const { chapters, ...fields } = book
  if (book.body !== undefined && chapters !== undefined) {
    ctx.addIssue({ code: 'custom', path: ['body'], message: 'body and chapters were both given; keep body and remove chapters' })
    ctx.addIssue({ code: 'custom', path: ['chapters'], message: 'chapters and body were both given; keep body and remove chapters' })
  }
  const notes = resolveNoteSeries({
    lang: book.lang,
    lineNumberSystem: resolvedLineNumberSystem(book.lineNumbers, book.numbering.body, book.lang),
    footnotes: book.footnotes,
    endnotes: book.endnotes,
    notes: book.notes,
  })
  const footnote = notes[0]
  const endnote = notes[1]
  if (!footnote || !endnote) throw new Error('note series resolution did not produce the two default series')
  for (const issue of noteSeriesIssues(notes, book.mode, book.notes)) ctx.addIssue({ code: 'custom', ...issue })
  return {
    ...fields,
    body: book.body ?? chapters ?? [],
    bodyKey: book.body === undefined && chapters !== undefined ? ('chapters' as const) : ('body' as const),
    numbering: divisionNumbering(book.lang, book.numbering),
    footnotes: { ...book.footnotes, marker: footnote.marker },
    endnotes: { ...book.endnotes, marker: endnote.marker, title: endnote.title },
    notes,
  }
})

type ResolvedBookValue = z.infer<typeof ResolvedBook>

function declaredPartNames(items: ResolvedBookValue['body']): string[] {
  return items.flatMap((item) => (isPart(item) ? [item.name, ...declaredPartNames(item.children)] : []))
}

function refineNamedPageGeometries(book: ResolvedBookValue, ctx: z.RefinementCtx): void {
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
  book: ResolvedBookValue,
  trim: ReturnType<typeof sheetMm>,
  parents: NonNullable<ReturnType<typeof resolveBookPageGeometry>>['parents'],
  ctx: z.RefinementCtx,
): void {
  const flowing = bookSections(book).filter(({ entry }) => flowingSection(entry))
  flowing.forEach((section, index) => {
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

function refineParentPageGeometry(book: ResolvedBookValue, ctx: z.RefinementCtx): void {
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

function refineBookVariables(book: ResolvedBookValue, ctx: z.RefinementCtx): void {
  refineDocumentVariables(
    {
      variables: book.variables,
      headTemplates: book.headTemplates,
      parentPages: book.parentPages,
      templates: book.templates,
      partNames: declaredPartNames([...book.frontMatter, ...book.body, ...book.endMatter]),
      recordSlotNames: bookSections(book).flatMap(({ entry }) => ('values' in entry && entry.values ? Object.keys(entry.values) : [])),
      metadata: { extra: book.extra },
      kind: 'book',
      lang: book.lang,
    },
    ctx,
  )
}

export function refineBookPolicies(book: ResolvedBookValue, ctx: z.RefinementCtx): void {
  for (const issue of structuralBookIssues(book)) ctx.addIssue({ code: 'custom', ...issue })
  const sections = bookSections(book)
  const geometryByPath = new Map(sections.map((section) => [section.path.join('.'), sectionPageGeometry(book, section)]))
  refineNamedPageGeometries(book, ctx)
  const opensFacts = bookSectionOpensFacts(book).map((fact) => {
    const geometry = geometryByPath.get(fact.path.join('.'))
    return { ...fact, ...(geometry === undefined ? {} : { geometry }) }
  })
  for (const issue of sectionOpensIssues(opensFacts)) {
    ctx.addIssue({ code: 'custom', ...issue })
  }
  const numberedSections = sections.flatMap(({ entry, division, id, path }) =>
    !isPart(entry) && 'numbering' in entry && entry.numbering !== undefined
      ? [{ id, ...(entry.title === undefined ? {} : { title: plainText(entry.title) }), division, path, numbering: entry.numbering }]
      : [],
  )
  for (const issue of sectionNumberingIssues({ mode: book.mode, systems: book.numbering, sections: numberedSections })) {
    ctx.addIssue({ code: 'custom', ...issue })
  }
  for (const issue of structureNumberingIssues(book)) ctx.addIssue({ code: 'custom', ...issue })
  if (book.mode === 'paginated' && !book.page) {
    ctx.addIssue({ code: 'custom', path: ['page'], message: 'a paginated book needs page; set page or use continuous mode' })
  }
  if (
    book.frontMatter.length > 0 &&
    book.numbering.printed.frontMatter &&
    book.numbering.printed.body &&
    book.numbering.frontMatter === book.numbering.body
  ) {
    ctx.addIssue({
      code: 'custom',
      path: ['numbering'],
      message:
        `front-matter and body numbering are both ${book.numbering.body}; the two must differ when both divisions print their ` +
        'folios, or set numbering.printed.frontMatter or numbering.printed.body to false to share the system',
    })
  }
  for (const issue of bookParentIssues(book)) ctx.addIssue({ code: 'custom', ...issue })
  refineParentPageGeometry(book, ctx)
}

const RefinedBook = ResolvedBook.superRefine((book, ctx) => {
  refineBookVariables(book, ctx)
  refineBookPolicies(book, ctx)
})

const DepthCheckedBook = z.preprocess((value, ctx) => {
  for (const issue of partDepthIssues(value)) ctx.addIssue({ code: 'custom', ...issue })
  return value
}, RefinedBook)

export const Book = DepthCheckedBook.transform((book) => withoutFields(book, ['bodyKey']))
export type Book = z.infer<typeof Book>

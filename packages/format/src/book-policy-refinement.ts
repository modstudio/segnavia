import type { z } from 'zod'
import { sectionPageGeometry } from './book-page-geometry.ts'
import { refineNamedPageGeometries, refineParentPageGeometry } from './book-page-geometry-refinement.ts'
import { bookParentIssues, bookSectionOpensFacts, bookSections, isPart } from './book-section.ts'
import { structuralBookIssues } from './book-structure-policy.ts'
import type { NumberSystem } from './numbering.ts'
import { sectionNumberingIssues } from './section-numbering-policy.ts'
import { sectionOpensIssues } from './section-opens-policy.ts'
import { structureNumberingIssues } from './structure-numbering-policy.ts'
import { refineBookStyleSets, type StyleSetSource } from './style-sets.ts'
import { plainText } from './text-run.ts'

type ResolvedBookValue = StyleSetSource &
  Parameters<typeof structuralBookIssues>[0] &
  Parameters<typeof refineParentPageGeometry>[0] &
  Parameters<typeof bookParentIssues>[0] &
  Parameters<typeof structureNumberingIssues>[0] & {
    numbering: Parameters<typeof structureNumberingIssues>[0]['numbering'] & {
      frontMatter: NumberSystem
      body: NumberSystem
      printed: { frontMatter: boolean; body: boolean }
    }
  }

export function refineBookPolicies(book: ResolvedBookValue, ctx: z.RefinementCtx): void {
  for (const issue of structuralBookIssues(book)) ctx.addIssue({ code: 'custom', ...issue })
  refineBookStyleSets(book, ctx)
  const sections = bookSections(book)
  const geometryByPath = new Map(sections.map((section) => [section.path.join('.'), sectionPageGeometry(book, section)]))
  refineNamedPageGeometries(book, ctx)
  const opensFacts = bookSectionOpensFacts(book).map((fact) => {
    const geometry = geometryByPath.get(fact.path.join('.'))
    return { ...fact, ...(geometry === undefined ? {} : { geometry }) }
  })
  for (const issue of sectionOpensIssues(opensFacts)) ctx.addIssue({ code: 'custom', ...issue })
  const numberedSections = sections.flatMap(({ entry, division, id, path }) =>
    !isPart(entry) && 'numbering' in entry && entry.numbering !== undefined
      ? [{ id, ...(entry.title === undefined ? {} : { title: plainText(entry.title) }), division, path, numbering: entry.numbering }]
      : [],
  )
  for (const issue of sectionNumberingIssues({ mode: book.mode, systems: book.numbering, sections: numberedSections }))
    ctx.addIssue({ code: 'custom', ...issue })
  for (const issue of structureNumberingIssues(book)) ctx.addIssue({ code: 'custom', ...issue })
  if (book.mode === 'paginated' && !book.page)
    ctx.addIssue({ code: 'custom', path: ['page'], message: 'a paginated book needs page; set page or use continuous mode' })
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

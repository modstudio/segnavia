// The book's divisions, with their entries and the restarts the file's sections ask for.
import { type DocumentInput, defaultPageNumbering } from '@segnavia/format'
import type { ImportedPage } from './art-pages.ts'
import { chapterEntries, entryNodes, entryStories, type ImportedChapter, placePages } from './chapter-entries.ts'
import { documentPages, type PageUse } from './chapter-parents.ts'
import type { IdmlConversion } from './conversion.ts'
import type { IdmlModel } from './model.ts'
import type { ReportCollector } from './report.ts'
import { sectionNumbering } from './section-numbering.ts'

interface BookChildrenInput {
  model: IdmlModel
  chapters: ImportedChapter[]
  artPages: ImportedPage[]
  storyPages: Map<string, PageUse[]>
  language: string | undefined
  report: ReportCollector
  newId: () => string
  conversion?: IdmlConversion | undefined
}

export function bookChildren({
  model,
  chapters,
  artPages,
  storyPages,
  language,
  report,
  newId,
  conversion,
}: BookChildrenInput): Pick<DocumentInput, 'numbering' | 'children'> {
  const firstPage = (story: string) => storyPages.get(story)?.[0]?.ordinal ?? Number.MAX_SAFE_INTEGER
  const entries = placePages(chapterEntries(chapters, conversion), artPages, firstPage)
  const pagesOf = new Map<string, string[]>(artPages.map((page) => [page.story, [page.page]]))
  for (const [story, uses] of storyPages)
    pagesOf.set(
      story,
      uses.map((use) => use.page.id),
    )
  const plan = sectionNumbering({
    sections: model.sections ?? [],
    pages: documentPages(model),
    entries: entries.map((entry) => entryStories(entry).map((flow) => ({ ...flow, pages: pagesOf.get(flow.story) ?? [] }))),
    defaultSystem: defaultPageNumbering(language),
  })
  report.sectionNumbering.push(...plan.issues)
  const nodes = entryNodes(entries, plan.restarts, newId)
  const front = nodes.slice(0, plan.frontEntries)
  return {
    ...(plan.numbering ? { numbering: plan.numbering } : {}),
    children: [
      ...(front.length > 0 ? [{ type: 'division' as const, name: 'front' as const, children: front }] : []),
      { type: 'division', name: 'body', children: nodes.slice(plan.frontEntries) },
    ],
  }
}

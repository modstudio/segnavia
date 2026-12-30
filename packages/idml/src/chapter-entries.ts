// The book's top-level entries, chapters, parts and pages of their own, in reading order.
import type { DocumentInput, ParentRules } from '@segnavia/format'
import { conditionedHtml } from './conditions.ts'
import type { IdmlConversion } from './conversion.ts'
import type { SectionOpener } from './opener-art.ts'

export interface ImportedChapter {
  kind: 'chapter'
  story: string
  title: string
  html: string
  opener?: SectionOpener
  parentRules?: ParentRules
  /** The conditions the whole chapter is shown under. */
  conditions?: string[]
}

/** A page no story reaches, held as a section of its own. */
export interface ImportedPage {
  kind: 'page'
  /** The page, and its place in the reading order. */
  page: string
  ordinal: number
  parent: string
  html: string
}

type ImportedSection = ImportedChapter | ImportedPage

/** What a section is known by where the file's numbering is worked out. */
export const sectionKey = (section: ImportedSection): string => (section.kind === 'chapter' ? section.story : `page:${section.page}`)

export type ChapterEntry =
  | { section: ImportedSection }
  | { part: { name: string; title?: string; openers: ImportedChapter[]; sections: ImportedSection[] } }

type DocumentChild = DocumentInput['children'][number]

export function chapterEntries(chapters: ImportedChapter[], conversion?: IdmlConversion): ChapterEntry[] {
  if (!conversion || 'none' in conversion.answers.parts) return chapters.map((chapter) => ({ section: chapter }))
  const byStory = new Map(chapters.map((chapter) => [chapter.story, chapter]))
  const leading = conversion.parts.leadingStories.flatMap((story) => byStory.get(story) ?? []).map((section) => ({ section }))
  const parts = conversion.parts.parts.map((part, index) => {
    const runChapters = part.stories.flatMap((story) => byStory.get(story) ?? [])
    const openerStories = new Set(part.openerStories)
    const chapterStories = new Set(part.chapterStories)
    return {
      part: {
        name: `part-${index + 1}`,
        ...(part.title ? { title: part.title } : {}),
        openers: runChapters.filter((chapter) => openerStories.has(chapter.story)),
        sections: runChapters.filter((chapter) => chapterStories.has(chapter.story)),
      },
    }
  })
  return [...leading, ...parts]
}

/**
 * Puts each page of its own before the first chapter that starts after it. One
 * that falls inside a part's run is the part's; one ahead of a part stays ahead.
 */
export function placePages(entries: ChapterEntry[], pages: readonly ImportedPage[], firstPage: (story: string) => number): ChapterEntry[] {
  const waiting = [...pages].sort((left, right) => left.ordinal - right.ordinal)
  const startOf = (section: ImportedSection) => (section.kind === 'page' ? section.ordinal : firstPage(section.story))
  const before = (ordinal: number): ImportedPage[] => {
    const count = waiting.findIndex((page) => page.ordinal > ordinal)
    return waiting.splice(0, count < 0 ? waiting.length : count)
  }
  const placed = entries.flatMap((entry): ChapterEntry[] => {
    if ('section' in entry) return [...before(startOf(entry.section)).map((section) => ({ section })), entry]
    const { openers, sections } = entry.part
    const starts = [...openers, ...sections].map(startOf)
    const ahead = before(Math.min(...starts)).map((section) => ({ section }))
    const held = sections.flatMap((section) => [...before(startOf(section)), section])
    return [...ahead, { part: { ...entry.part, sections: held } }]
  })
  return [...placed, ...waiting.map((section) => ({ section }))]
}

/** The flows an entry holds, a part's openers marked. */
export function entryFlows(entry: ChapterEntry): { key: string; partOpener: boolean }[] {
  if ('section' in entry) return [{ key: sectionKey(entry.section), partOpener: false }]
  return [
    ...entry.part.openers.map((opener) => ({ key: sectionKey(opener), partOpener: true })),
    ...entry.part.sections.map((section) => ({ key: sectionKey(section), partOpener: false })),
  ]
}

function sectionNode(section: ImportedSection, restarts: ReadonlyMap<string, number>, newId: () => string): DocumentChild {
  const restart = restarts.get(sectionKey(section))
  const numbering = restart === undefined ? {} : { numbering: { restart } }
  if (section.kind === 'page') {
    return {
      type: 'section',
      id: newId(),
      opens: 'any',
      parentRules: [{ parent: section.parent }],
      ...numbering,
      children: [{ type: 'page', body: { html: section.html } }],
    }
  }
  return {
    type: 'section',
    id: newId(),
    title: section.title,
    ...(section.opener ? { opener: section.opener } : {}),
    ...(section.conditions ? { conditions: section.conditions } : {}),
    ...(section.parentRules ? { parentRules: section.parentRules } : {}),
    ...numbering,
    children: [{ type: 'flow', html: section.html }],
  }
}

export function entryNodes(entries: ChapterEntry[], restarts: ReadonlyMap<string, number>, newId: () => string): DocumentChild[] {
  return entries.map((entry) => {
    if ('section' in entry) return sectionNode(entry.section, restarts, newId)
    const { name, title, openers, sections } = entry.part
    const children = sections.map((section) => sectionNode(section, restarts, newId))
    return {
      type: 'part',
      id: newId(),
      name,
      contents: true,
      ...(title ? { title } : {}),
      ...(openers.length > 0 ? { html: openers.map((chapter) => conditionedHtml(chapter.html, chapter.conditions ?? [])).join('') } : {}),
      ...(openers[0]?.parentRules ? { parentRules: openers[0].parentRules } : {}),
      children,
    }
  })
}

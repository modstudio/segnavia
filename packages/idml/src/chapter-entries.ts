// The book's top-level entries, chapters and parts, in reading order.
import type { DocumentInput, ParentRules } from '@segnavia/format'
import { conditionedHtml } from './conditions.ts'
import type { IdmlConversion } from './conversion.ts'

export interface ImportedChapter {
  story: string
  title: string
  html: string
  parentRules?: ParentRules
  /** The conditions the whole chapter is shown under. */
  conditions?: string[]
}

export type ChapterEntry =
  | { chapter: ImportedChapter }
  | { part: { name: string; title?: string; openers: ImportedChapter[]; chapters: ImportedChapter[] } }

type DocumentChild = DocumentInput['children'][number]

export function chapterEntries(chapters: ImportedChapter[], conversion?: IdmlConversion): ChapterEntry[] {
  if (!conversion || 'none' in conversion.answers.parts) return chapters.map((chapter) => ({ chapter }))
  const byStory = new Map(chapters.map((chapter) => [chapter.story, chapter]))
  const leading = conversion.parts.leadingStories.flatMap((story) => byStory.get(story) ?? []).map((chapter) => ({ chapter }))
  const parts = conversion.parts.parts.map((part, index) => {
    const runChapters = part.stories.flatMap((story) => byStory.get(story) ?? [])
    const openerStories = new Set(part.openerStories)
    const chapterStories = new Set(part.chapterStories)
    return {
      part: {
        name: `part-${index + 1}`,
        ...(part.title ? { title: part.title } : {}),
        openers: runChapters.filter((chapter) => openerStories.has(chapter.story)),
        chapters: runChapters.filter((chapter) => chapterStories.has(chapter.story)),
      },
    }
  })
  return [...leading, ...parts]
}

/** The stories an entry holds, a part's openers marked. */
export function entryStories(entry: ChapterEntry): { story: string; partOpener: boolean }[] {
  if ('chapter' in entry) return [{ story: entry.chapter.story, partOpener: false }]
  return [
    ...entry.part.openers.map(({ story }) => ({ story, partOpener: true })),
    ...entry.part.chapters.map(({ story }) => ({ story, partOpener: false })),
  ]
}

function chapterSection(chapter: ImportedChapter, restarts: ReadonlyMap<string, number>, newId: () => string): DocumentChild {
  const restart = restarts.get(chapter.story)
  return {
    type: 'section',
    id: newId(),
    title: chapter.title,
    ...(chapter.conditions ? { conditions: chapter.conditions } : {}),
    ...(chapter.parentRules ? { parentRules: chapter.parentRules } : {}),
    ...(restart === undefined ? {} : { numbering: { restart } }),
    children: [{ type: 'flow', html: chapter.html }],
  }
}

export function entryNodes(entries: ChapterEntry[], restarts: ReadonlyMap<string, number>, newId: () => string): DocumentChild[] {
  return entries.map((entry) => {
    if ('chapter' in entry) return chapterSection(entry.chapter, restarts, newId)
    const { name, title, openers, chapters } = entry.part
    const children = chapters.map((chapter) => chapterSection(chapter, restarts, newId))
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

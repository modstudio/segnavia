// Makes an answered opening page's art the chapter's opener, over a heading of the chapter's own.
import { chapterTitle } from './chapter-titles.ts'
import type { IdmlModel } from './model.ts'
import { type ArtworkRefusal, hasOpenerArt, openerArtwork, openerItems, type SectionOpener } from './opener-art.ts'
import { withoutTitle } from './opener-title.ts'
import { layerHeld, type PlacedArtContext, shownOn } from './placed-art.ts'
import type { IdmlPage, IdmlStory } from './types.ts'

/** What the host asks of the opening pages. */
export interface OpenerRequest {
  /** The names of the pages whose art opens a chapter. */
  pages: ReadonlySet<string>
  titleStyle: string | undefined
  /** The stories a part opens with, which are no section of their own. */
  partOpeners: ReadonlySet<string>
}

export const NO_OPENERS: OpenerRequest = { pages: new Set(), titleStyle: undefined, partOpeners: new Set() }

interface OpeningPage {
  page: IdmlPage
  flow: { story: IdmlStory; marked: string }
  /** The claimed headers, from the top of the page. */
  headers: { frame: { story: string; layer?: string }; marked: string }[]
}

export interface OpenedChapter {
  opener: SectionOpener
  /** The header text that stays ahead of the chapter's own. */
  lead: string
  /** The chapter's own text. */
  text: string
}

// The chapter as its opener leaves it, or why the page cannot open it.
function opening(
  model: IdmlModel,
  { page, flow, headers }: OpeningPage,
  request: OpenerRequest,
  context: PlacedArtContext,
): OpenedChapter | 'part opener' | 'untitled' | ArtworkRefusal {
  if (request.partOpeners.has(flow.story.id)) return 'part opener'
  const held = new Map([[flow.story.id, headers.map((header) => header.frame.story)]])
  const title = chapterTitle(model, request.titleStyle, held)(flow.story)
  const pieces = title ? withoutTitle([...headers.map((header) => header.marked), flow.marked]) : undefined
  if (!pieces) return 'untitled'
  const opener = openerArtwork(page, context)
  if (typeof opener === 'string') return opener
  const lead = headers.map((header, index) => {
    const html = pieces[index] ?? ''
    return html ? layerHeld(html, header.frame.layer, context.conditions) : ''
  })
  return { opener, lead: lead.join(''), text: pieces.at(-1) ?? '' }
}

/** Undefined where the page was not asked for, or cannot open its chapter, which is reported. */
export function openedChapter(
  model: IdmlModel,
  entry: OpeningPage,
  request: OpenerRequest,
  context: PlacedArtContext,
): OpenedChapter | undefined {
  if (!request.pages.has(entry.page.name) || !hasOpenerArt(entry.page, context.conditions)) return undefined
  const shown = shownOn(context.conditions)
  for (const item of openerItems(entry.page).filter((item) => !shown(item)))
    context.report.add(context.report.unsupportedElements, 'opener:art on a hidden layer', item.location)
  const chapter = opening(model, entry, request, context)
  if (typeof chapter !== 'string') return chapter
  context.report.add(context.report.unsupportedElements, `opener:${chapter}`, entry.page.id)
  return undefined
}

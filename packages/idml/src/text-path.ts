// Type on a path: which stories a page item's outline carries, where they can be
// set, and which keep flowing with the reason reported.
import type { TextDirection } from '@segnavia/format'
import { insideFlow } from './art-pages.ts'
import { documentPages, type PageUse } from './chapter-parents.ts'
import type { IdmlModel } from './model.ts'
import type { OpenerPlan } from './openers.ts'
import type { PathDrawing, PathDrawings } from './placed-art.ts'
import type { ReportCollector } from './report.ts'
import type { StoryHtmlResult } from './stories.ts'
import type { StyleMapper } from './styles.ts'
import { pathLine, pathSettings, pathText, textPathSvg } from './text-path-svg.ts'
import type { IdmlPage, IdmlStory, IdmlTextPath } from './types.ts'

export interface TextPathContext {
  model: IdmlModel
  mapped: { story: IdmlStory; mapped: StoryHtmlResult }[]
  storyPages: Map<string, PageUse[]>
  planned: OpenerPlan
  styles: StyleMapper
  bookDirection: TextDirection
  report: ReportCollector
}

export interface TextPaths {
  drawings: PathDrawings
  /** The stories set on a path, which no longer flow. */
  stories: Set<string>
}

/** A page holds a placed item where a chapter opens on it, or nothing flows through it. */
function placeable({ model, mapped, storyPages, planned }: TextPathContext): (page: IdmlPage) => boolean {
  const onPaths = new Set(documentPages(model).flatMap((page) => (page.textPaths ?? []).map((path) => path.story)))
  const flows = mapped.map(({ story }) => story.id).filter((id) => !planned.claimed.has(id) && !onPaths.has(id))
  const ordinals = new Map(documentPages(model).map((page, ordinal) => [page, ordinal]))
  return (page) => planned.flows.has(page) || (page.stories.length === 0 && !insideFlow(ordinals.get(page) ?? 0, flows, storyPages))
}

/** The stories that are in a text frame, or on more than one path, which run from one to the next. */
function threadedStories(model: IdmlModel): Set<string> {
  const pages = documentPages(model)
  const seen = new Set(pages.flatMap((page) => page.stories))
  const threaded = new Set<string>()
  for (const path of pages.flatMap((page) => page.textPaths ?? [])) {
    if (seen.has(path.story)) threaded.add(path.story)
    seen.add(path.story)
  }
  return threaded
}

export function textPathDrawings(context: TextPathContext): TextPaths {
  const { model, mapped, report } = context
  const byId = new Map(mapped.map((entry) => [entry.story.id, entry]))
  const fits = placeable(context)
  const threaded = threadedStories(model)
  const drawings = new Map<IdmlPage, PathDrawing[]>()
  const stories = new Set<string>()
  const draw = (page: IdmlPage, path: IdmlTextPath): PathDrawing | string => {
    const entry = byId.get(path.story)
    if (!entry) return 'missing story'
    if (threaded.has(path.story)) return 'threaded'
    if (path.hidden) return 'hidden'
    if (!fits(page)) return 'page of flowing text'
    const line = pathLine(path)
    if (typeof line === 'string') return line
    const settings = pathSettings(path)
    if (typeof settings === 'string') return settings
    const text = pathText(entry, context)
    if (typeof text === 'string') return text
    for (const ignored of [...settings.ignored, ...text.ignored])
      report.add(report.unsupportedElements, `TextPath:${ignored}`, path.location)
    return textPathSvg(path, line, settings, text)
  }
  for (const page of documentPages(model)) {
    for (const path of page.textPaths ?? []) {
      const drawing = draw(page, path)
      if (typeof drawing === 'string') {
        report.add(report.unsupportedElements, `TextPath:${drawing}`, path.location)
        continue
      }
      stories.add(path.story)
      drawings.set(page, [...(drawings.get(page) ?? []), { ...drawing, ...(path.layer === undefined ? {} : { layer: path.layer }) }])
    }
  }
  return { drawings, stories }
}

// Type on a path: which stories a page item's outline carries, where they can be
// set, and which keep flowing with the reason reported.
import type { TextDirection } from '@segnavia/format'
import { keptPages, unreached } from './art-pages.ts'
import { documentPages, type PageUse } from './chapter-parents.ts'
import type { ConditionMapper } from './conditions.ts'
import type { IdmlModel } from './model.ts'
import type { OpenerPlan } from './openers.ts'
import { isSwitchedOn, type PathDrawing, type PathDrawings } from './placed-art.ts'
import { onLayer } from './placements.ts'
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
  /** The stories that can flow, the same ones the designed pages are kept around. */
  flows: readonly string[]
  styles: StyleMapper
  bookDirection: TextDirection
  conditions: ConditionMapper
  report: ReportCollector
}

export interface TextPaths {
  drawings: PathDrawings
  /** The stories set on a path, which no longer flow. */
  stories: Set<string>
}

/** A page holds a placed item where a chapter opens on it, or nothing flows through it. */
function placeable({ model, flows, storyPages, planned }: TextPathContext): (page: IdmlPage) => boolean {
  const ordinals = new Map(documentPages(model).map((page, ordinal) => [page, ordinal]))
  return (page) => planned.flows.has(page) || unreached(page, ordinals.get(page) ?? 0, flows, storyPages)
}

/** The stories that are in a text frame, or on more than one path, which run from one to the next. */
function threadedStories(model: IdmlModel): Set<string> {
  const pages = documentPages(model)
  const seen = new Set(pages.flatMap((page) => page.stories))
  const threaded = new Set<string>()
  for (const path of pages.flatMap((page) => page.textPaths ?? []).filter(isSwitchedOn)) {
    if (seen.has(path.story)) threaded.add(path.story)
    seen.add(path.story)
  }
  return threaded
}

// A page holding nothing shown is not kept after the body starts, so a path on a hidden layer there has no page.
function refuseUnkept(context: TextPathContext, drawings: Map<IdmlPage, PathDrawing[]>, stories: Set<string>): void {
  const { planned, report } = context
  const kept = new Set(keptPages({ ...context, paths: drawings }).map(([, page]) => page))
  for (const page of drawings.keys()) {
    if (planned.flows.has(page) || kept.has(page)) continue
    drawings.delete(page)
    for (const path of page.textPaths ?? []) {
      if (stories.delete(path.story)) report.add(report.unsupportedElements, 'TextPath:hidden layer', path.location)
    }
  }
}

export function textPathDrawings(context: TextPathContext): TextPaths {
  const { model, mapped, report } = context
  const byId = new Map(mapped.map((entry) => [entry.story.id, entry]))
  const fits = placeable(context)
  const threaded = threadedStories(model)
  const drawings = new Map<IdmlPage, PathDrawing[]>()
  const stories = new Set<string>()
  const draw = (page: IdmlPage, path: IdmlTextPath): PathDrawing | string => {
    if (!isSwitchedOn(path)) return 'hidden'
    const entry = byId.get(path.story)
    if (!entry) return 'missing story'
    if (threaded.has(path.story)) return 'threaded'
    if (!fits(page)) return 'page of flowing text'
    const line = pathLine(path)
    if (typeof line === 'string') return line
    const settings = pathSettings(path)
    if (typeof settings === 'string') return settings
    const text = pathText(entry, context)
    if (typeof text === 'string') return text
    // The path is drawn, so what it goes without is a property, not a refused element.
    for (const ignored of [...settings.ignored, ...text.ignored]) report.add(report.unsupportedStyleProperties, ignored, path.location)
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
      drawings.set(page, [...(drawings.get(page) ?? []), { ...drawing, ...onLayer(path.layer) }])
    }
  }
  refuseUnkept(context, drawings, stories)
  return { drawings, stories }
}

import type { PageUse } from './chapter-parents.ts'
import type { ConditionMapper } from './conditions.ts'
import type { MasterMapping } from './masters.ts'
import type { IdmlModel } from './model.ts'
import type { SectionOpener } from './opener-art.ts'
import { NO_OPENERS, type OpenerRequest, openedChapter } from './opener-section.ts'
import {
  type AssetResolver,
  drawnArt,
  drawnLinks,
  drawnPaths,
  layerHeld,
  type PathDrawing,
  type PathDrawings,
  type PlacedArtContext,
} from './placed-art.ts'
import { formatRoundedNumber, positionedBoxStyle } from './positioned-box.ts'
import type { ReportCollector } from './report.ts'
import type { StoryHtmlResult } from './stories.ts'
import type { IdmlBounds, IdmlFramePlacement, IdmlPage, IdmlStory, IdmlTextNode } from './types.ts'

export interface MappedStory {
  story: IdmlStory
  mapped: StoryHtmlResult
  /** The markup with its title paragraphs marked, which only an opener reads. */
  marked: string
}

interface PositionedHeader {
  frame: IdmlFramePlacement
  html: string
  marked: string
}

function storyFramePages(model: IdmlModel): Map<string, Set<string>> {
  const result = new Map<string, Set<string>>()
  for (const spread of model.spreads) {
    for (const page of spread.pages) {
      for (const frame of page.bodyFrames ?? []) {
        const pages = result.get(frame.story) ?? new Set<string>()
        pages.add(page.id)
        result.set(frame.story, pages)
      }
    }
  }
  return result
}

function textLength(node: IdmlTextNode | undefined): number {
  if (!node) return 0
  return (node.text?.length ?? 0) + node.children.reduce((total, child) => total + textLength(child), 0)
}

function frameRank(page: IdmlPage, story: string): { area: number; top: number } {
  return (page.bodyFrames ?? [])
    .filter((frame) => frame.story === story)
    .reduce(
      (best, frame) => {
        const area = (frame.bounds.right - frame.bounds.left) * (frame.bounds.bottom - frame.bounds.top)
        return area > best.area || (area === best.area && frame.bounds.top > best.top) ? { area, top: frame.bounds.top } : best
      },
      { area: 0, top: Number.NEGATIVE_INFINITY },
    )
}

function selectedFlows(stories: IdmlStory[], first: Map<string, PageUse>, framePages: Map<string, Set<string>>): Map<IdmlPage, IdmlStory> {
  const candidates = new Map<IdmlPage, IdmlStory[]>()
  for (const story of stories) {
    const page = first.get(story.id)?.page
    if (page) candidates.set(page, [...(candidates.get(page) ?? []), story])
  }
  const selected = new Map<IdmlPage, IdmlStory>()
  for (const [page, entries] of candidates) {
    entries.sort((left, right) => {
      const preferred = (entry: IdmlStory) => (framePages.get(entry.id)?.size ?? 0) > 1 || (entry.frame?.columns ?? 0) >= 2
      const preference = Number(preferred(right)) - Number(preferred(left))
      if (preference !== 0) return preference
      const leftFrame = frameRank(page, left.id)
      const rightFrame = frameRank(page, right.id)
      return rightFrame.area - leftFrame.area || rightFrame.top - leftFrame.top
    })
    const winner = entries[0]
    if (winner) selected.set(page, winner)
  }
  return selected
}

interface OpenerOptions {
  resolve?: AssetResolver | undefined
  planned?: OpenerPlan | undefined
  conditions?: ConditionMapper | undefined
  requested?: OpenerRequest | undefined
  paths?: PathDrawings | undefined
}

interface TitleBlockItems {
  page: Pick<IdmlPage, 'art' | 'links'>
  headers: PositionedHeader[]
  paths: readonly PathDrawing[]
}

interface TitleBlockContext {
  model: IdmlModel
  use: PageUse
  masters: MasterMapping
  content: PlacedArtContext
}

function titleBlock({ page, headers, paths }: TitleBlockItems, { model, use, masters, content }: TitleBlockContext): string {
  const itemBounds = [
    ...paths.map((item) => item.bounds),
    ...(page.art ?? []).map((item) => item.bounds),
    ...headers.map((item) => item.frame.bounds),
    ...(page.links ?? []).map((item) => item.bounds),
  ]
  if (itemBounds.length === 0) return ''
  const top = Math.min(...itemBounds.map((item) => item.top))
  const bottom = Math.max(...itemBounds.map((item) => item.bottom))
  const style = (bounds: IdmlBounds) =>
    positionedBoxStyle(bounds, {
      pageWidth: model.preferences.pageWidth,
      margin: masters.marginFor(use.page, use.ordinal),
      rtl: model.preferences.binding === 'right-to-left',
      blockOrigin: top,
      unit: 'pt',
    })
  const headerBoxes = headers.map((header) =>
    layerHeld(`<div style="${style(header.frame.bounds)}">${header.html}</div>`, header.frame.layer, content.conditions),
  )
  const children = [
    ...drawnArt({ ...use.page, art: page.art ?? [] }, style, content),
    ...drawnPaths(paths, style, content),
    ...headerBoxes,
    ...drawnLinks({ ...use.page, links: page.links ?? [] }, style, content),
  ]
  return `<div class="idml-title-block" style="position:relative;inline-size:100%;block-size:${formatRoundedNumber(bottom - top)}pt">${children.join('')}</div>`
}

export interface ChapterLead {
  /** The page's title block, or the header text beside an opener. */
  html: string
  /** The chapter's own text, which follows. */
  text: string
  opener?: SectionOpener
}

export interface OpenerMapping {
  claimed: Set<string>
  /** What leads each opening story; a story nothing leads has none. */
  leads: Map<string, ChapterLead>
  /** The header stories each opening story's title block holds, from the top of the page. */
  headers: Map<string, string[]>
  consumedPages: Set<IdmlPage>
}

export interface OpenerPlan {
  flows: Map<IdmlPage, string>
  claimed: Set<string>
}

export function planOpeners(model: IdmlModel, stories: IdmlStory[], pages: Map<string, PageUse[]>): OpenerPlan {
  const first = new Map([...pages].flatMap(([story, uses]) => (uses[0] ? [[story, uses[0]] as const] : [])))
  const framePages = storyFramePages(model)
  const byId = new Map(stories.map((story) => [story.id, story]))
  const flows = new Map<IdmlPage, string>()
  const claimed = new Set<string>()
  for (const [page, flow] of selectedFlows(stories, first, framePages)) {
    flows.set(page, flow.id)
    const flowLength = textLength(flow.root)
    for (const frame of page.bodyFrames ?? []) {
      if (frame.story === flow.id || claimed.has(frame.story) || framePages.get(frame.story)?.size !== 1) continue
      const header = byId.get(frame.story)
      if (!header || textLength(header.root) > flowLength) continue
      claimed.add(header.id)
    }
  }
  return { flows, claimed }
}

function claimHeaders(
  page: IdmlPage,
  flow: MappedStory,
  claimed: Set<string>,
  framePages: Map<string, Set<string>>,
  byId: Map<string, MappedStory>,
): PositionedHeader[] {
  const headers: PositionedHeader[] = []
  const flowLength = textLength(flow.story.root)
  for (const frame of page.bodyFrames ?? []) {
    if (frame.story === flow.story.id || claimed.has(frame.story) || framePages.get(frame.story)?.size !== 1) continue
    const header = byId.get(frame.story)
    if (!header || textLength(header.story.root) > flowLength || headers.some((candidate) => candidate.frame.story === frame.story))
      continue
    claimed.add(header.story.id)
    headers.push({ frame, html: header.mapped.html, marked: header.marked })
  }
  return headers
}

export function mapOpeners(
  model: IdmlModel,
  stories: MappedStory[],
  pages: Map<string, PageUse[]>,
  masters: MasterMapping,
  report: ReportCollector,
  { resolve = () => undefined, planned, conditions, requested = NO_OPENERS, paths }: OpenerOptions = {},
): OpenerMapping {
  const first = new Map([...pages].flatMap(([story, uses]) => (uses[0] ? [[story, uses[0]] as const] : [])))
  const framePages = storyFramePages(model)
  const byId = new Map(stories.map((entry) => [entry.story.id, entry]))
  const plan =
    planned ??
    planOpeners(
      model,
      stories.map((entry) => entry.story),
      pages,
    )
  const claimed = new Set(plan.claimed)
  const leads = new Map<string, ChapterLead>()
  const headerStories = new Map<string, string[]>()
  const consumedPages = new Set<IdmlPage>()
  for (const [page, flowId] of plan.flows) {
    const flow = byId.get(flowId)
    const use = first.get(flowId)
    if (!use || !flow) continue
    const fromTop = (headers: PositionedHeader[]) => [...headers].sort((left, right) => left.frame.bounds.top - right.frame.bounds.top)
    const headers = claimHeaders(page, flow, new Set(), framePages, byId).filter((header) => claimed.has(header.frame.story))
    const content = { swatches: model.swatches ?? [], report, resolve, conditions }
    const chapter = openedChapter(model, { page, flow, headers: fromTop(headers) }, requested, content)
    const drawings = paths?.get(page) ?? []
    const context = { model, use, masters, content }
    // An opener takes the page's art; type on a path stays text, so it leads the chapter beside it.
    const html = chapter
      ? chapter.lead + titleBlock({ page: {}, headers: [], paths: drawings }, context)
      : titleBlock({ page, headers, paths: drawings }, context)
    if (html || chapter) {
      consumedPages.add(page)
      leads.set(flow.story.id, { html, text: chapter?.text ?? flow.mapped.html, ...(chapter ? { opener: chapter.opener } : {}) })
    }
    headerStories.set(
      flow.story.id,
      fromTop(headers).map((header) => header.frame.story),
    )
  }
  return { claimed, leads, headers: headerStories, consumedPages }
}

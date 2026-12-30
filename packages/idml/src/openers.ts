import type { PageUse } from './chapter-parents.ts'
import type { ConditionMapper } from './conditions.ts'
import type { MasterMapping } from './masters.ts'
import type { IdmlModel } from './model.ts'
import { keptWhole, type OpenedChapter, type OpenerRequest, openedChapter } from './opener-section.ts'
import { type AssetResolver, drawnArt, drawnLinks, layerHeld, type PlacedArtContext } from './placed-art.ts'
import { formatRoundedNumber, positionedBoxStyle } from './positioned-box.ts'
import type { ReportCollector } from './report.ts'
import type { StoryHtmlResult } from './stories.ts'
import type { IdmlBounds, IdmlFramePlacement, IdmlPage, IdmlStory, IdmlTextNode } from './types.ts'

export interface MappedStory {
  story: IdmlStory
  mapped: StoryHtmlResult
}

interface PositionedHeader {
  frame: IdmlFramePlacement
  html: string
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
}

const NOTHING_REQUESTED: OpenerRequest = { pages: new Set(), titleStyle: undefined, partOpeners: new Set() }

function titleBlock(
  model: IdmlModel,
  use: PageUse,
  headers: PositionedHeader[],
  masters: MasterMapping,
  content: PlacedArtContext,
): string {
  const page = use.page
  const itemBounds = [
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
      margin: masters.marginFor(page, use.ordinal),
      rtl: model.preferences.binding === 'right-to-left',
      blockOrigin: top,
      unit: 'pt',
    })
  const headerBoxes = headers.map((header) =>
    layerHeld(`<div style="${style(header.frame.bounds)}">${header.html}</div>`, header.frame.layer, content.conditions),
  )
  const children = [...drawnArt(page, style, content), ...headerBoxes, ...drawnLinks(page, style, content)]
  return `<div class="idml-title-block" style="position:relative;inline-size:100%;block-size:${formatRoundedNumber(bottom - top)}pt">${children.join('')}</div>`
}

export interface OpenerMapping {
  claimed: Set<string>
  /** What leads each opening story: its page's title block, or the header text beside an opener. Empty where neither. */
  blocks: Map<string, string>
  /** The stories whose page art is their section's opener. */
  opened: Map<string, OpenedChapter>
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
    headers.push({ frame, html: header.mapped.html })
  }
  return headers
}

export function mapOpeners(
  model: IdmlModel,
  stories: MappedStory[],
  pages: Map<string, PageUse[]>,
  masters: MasterMapping,
  report: ReportCollector,
  { resolve = () => undefined, planned, conditions, requested = NOTHING_REQUESTED }: OpenerOptions = {},
): OpenerMapping {
  const first = new Map([...pages].flatMap(([story, uses]) => (uses[0] ? [[story, uses[0]] as const] : [])))
  const framePages = storyFramePages(model)
  const marked = new Map(stories.map((entry) => [entry.story.id, entry]))
  const byId = new Map(stories.map((entry) => [entry.story.id, keptWhole(entry)]))
  const plan =
    planned ??
    planOpeners(
      model,
      stories.map((entry) => entry.story),
      pages,
    )
  const claimed = new Set(plan.claimed)
  const blocks = new Map<string, string>()
  const headerStories = new Map<string, string[]>()
  const consumedPages = new Set<IdmlPage>()
  const opened = new Map<string, OpenedChapter>()
  for (const [page, flowId] of plan.flows) {
    const flow = byId.get(flowId)
    const use = first.get(flowId)
    if (!use || !flow) continue
    const fromTop = (headers: PositionedHeader[]) => [...headers].sort((left, right) => left.frame.bounds.top - right.frame.bounds.top)
    const claimedOn = (entries: Map<string, MappedStory>) =>
      claimHeaders(page, flow, new Set(), framePages, entries).filter((header) => claimed.has(header.frame.story))
    const content = { swatches: model.swatches ?? [], report, resolve, conditions }
    const opening = { page, flow: marked.get(flowId) ?? flow, headers: fromTop(claimedOn(marked)) }
    const chapter = openedChapter(model, opening, requested, content)
    const headers = claimedOn(byId)
    const block = chapter ? chapter.lead : titleBlock(model, use, headers, masters, content)
    if (chapter) opened.set(flow.story.id, chapter)
    if (block || chapter) consumedPages.add(page)
    blocks.set(flow.story.id, block)
    headerStories.set(
      flow.story.id,
      fromTop(headers).map((header) => header.frame.story),
    )
  }
  return { claimed, blocks, opened, headers: headerStories, consumedPages }
}

import { findActiveContent, sanitize } from '@segnavia/html'
import type { PageUse } from './chapter-parents.ts'
import { type ConditionMapper, conditionedHtml } from './conditions.ts'
import type { MasterMapping } from './masters.ts'
import type { IdmlModel } from './model.ts'
import { formatRoundedNumber, positionedBoxStyle } from './positioned-box.ts'
import type { ReportCollector } from './report.ts'
import type { StoryHtmlResult } from './stories.ts'
import { artSvg } from './svg-path.ts'
import type { IdmlAssetMap, IdmlBounds, IdmlFramePlacement, IdmlPage, IdmlStory, IdmlTextNode } from './types.ts'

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

function resolvedAsset(
  uri: string,
  asset: IdmlAssetMap | undefined,
  cache: Map<string, string | undefined>,
  report: ReportCollector,
): string | undefined {
  if (cache.has(uri)) return cache.get(uri)
  const markup = asset?.(uri)
  if (markup !== undefined) for (const finding of findActiveContent(markup)) report.strippedAsset(uri, finding)
  const clean = markup === undefined ? undefined : sanitize(markup)
  cache.set(uri, clean)
  return clean
}

interface OpenerOptions {
  asset?: IdmlAssetMap | undefined
  planned?: OpenerPlan | undefined
  conditions?: ConditionMapper | undefined
}

// What a title block draws its linked art and its items' conditions from.
interface BlockContent {
  asset: IdmlAssetMap | undefined
  cache: Map<string, string | undefined>
  conditions: ConditionMapper | undefined
}

function titleBlock(
  model: IdmlModel,
  use: PageUse,
  headers: PositionedHeader[],
  masters: MasterMapping,
  report: ReportCollector,
  { asset, cache, conditions }: BlockContent,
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
  const children: string[] = []
  const held = (html: string, layer: string | undefined) => conditionedHtml(html, conditions?.layer(layer) ?? [])
  for (const art of page.art ?? []) children.push(held(artSvg(art, model.swatches ?? [], style(art.bounds), report), art.layer))
  for (const header of headers) children.push(held(`<div style="${style(header.frame.bounds)}">${header.html}</div>`, header.frame.layer))
  for (const link of page.links ?? []) {
    const markup = resolvedAsset(link.uri, asset, cache, report) ?? ''
    children.push(held(`<div style="${style(link.bounds)}">${markup}</div>`, link.layer))
  }
  return `<div class="idml-title-block" style="position:relative;inline-size:100%;block-size:${formatRoundedNumber(bottom - top)}pt">${children.join('')}</div>`
}

export interface OpenerMapping {
  claimed: Set<string>
  /** The title block leading each opening story, empty where its page has none. */
  blocks: Map<string, string>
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
  { asset, planned, conditions }: OpenerOptions = {},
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
  const blocks = new Map<string, string>()
  const headerStories = new Map<string, string[]>()
  const consumedPages = new Set<IdmlPage>()
  const cache = new Map<string, string | undefined>()
  for (const [page, flowId] of plan.flows) {
    const flow = byId.get(flowId)
    const use = first.get(flowId)
    if (!use || !flow) continue
    const headers = claimHeaders(page, flow, new Set(), framePages, byId).filter((header) => claimed.has(header.frame.story))
    const block = titleBlock(model, use, headers, masters, report, { asset, cache, conditions })
    if (block) consumedPages.add(page)
    blocks.set(flow.story.id, block)
    headerStories.set(
      flow.story.id,
      [...headers].sort((left, right) => left.frame.bounds.top - right.frame.bounds.top).map((header) => header.frame.story),
    )
  }
  return { claimed, blocks, headers: headerStories, consumedPages }
}

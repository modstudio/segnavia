// A page no story reaches holds art or nothing. It becomes a designed page of its
// own when it has visible art, or lies before the body starts, so that front
// matter keeps its pages and numbering. A flowing chapter has no pages to hold one.
import type { PageUse } from './chapter-parents.ts'
import { documentPages, roleFor } from './chapter-parents.ts'
import type { ConditionMapper } from './conditions.ts'
import { identified } from './imported-chapters.ts'
import type { MasterMapping } from './masters.ts'
import type { IdmlModel } from './model.ts'
import { drawnArt, drawnLinks, type PlacedArtContext } from './placed-art.ts'
import { formatRoundedNumber, positionedBoxStyle } from './positioned-box.ts'
import type { ReportCollector } from './report.ts'
import { bodyStartPage } from './section-numbering.ts'
import type { IdmlAssetMap, IdmlBounds, IdmlLinkPlacement, IdmlPage } from './types.ts'

export interface ImportedPage {
  /** Stands for the page where a chapter is known by its story. */
  story: string
  /** The page, and its place in the reading order. */
  page: string
  ordinal: number
  parent: string
  html: string
}

interface ArtPageContext {
  model: IdmlModel
  /** The stories that flow as chapters or part openers. */
  flows: readonly string[]
  storyPages: Map<string, PageUse[]>
  masters: MasterMapping
  report: ReportCollector
  conditions: ConditionMapper
  asset: IdmlAssetMap | undefined
  newId: () => string
}

function hasVisibleArt(page: IdmlPage, conditions: ConditionMapper): boolean {
  const placed = [...(page.art ?? []), ...(page.links ?? [])]
  return (page.unmapped?.length ?? 0) > 0 || placed.some((item) => conditions.layer(item.layer).length === 0)
}

// Without a numbering boundary, the body starts on the first page a story reaches.
function bodyStart(model: IdmlModel, pages: IdmlPage[]): number {
  return bodyStartPage(model.sections ?? [], pages) ?? pages.findIndex((page) => page.stories.length > 0)
}

function insideFlow(ordinal: number, flows: readonly string[], storyPages: Map<string, PageUse[]>): boolean {
  return flows.some((story) => {
    const uses = storyPages.get(story) ?? []
    return uses.some((use) => use.ordinal < ordinal) && uses.some((use) => use.ordinal > ordinal)
  })
}

// An unfilled shape keeps its outline only in the file, so nothing of it is drawn.
function reportUnfilled(page: IdmlPage, report: ReportCollector): void {
  for (const polygon of (page.art ?? []).flatMap((art) => art.polygons)) {
    if (polygon.fill === 'None' || polygon.fill.endsWith('/None'))
      report.add(report.unsupportedElements, 'unfilled Polygon', polygon.location)
  }
}

function pageHtml(page: IdmlPage, content: PlacedArtContext, model: IdmlModel): string {
  const { pageWidth, pageHeight, binding } = model.preferences
  const style = (bounds: IdmlBounds) =>
    positionedBoxStyle(bounds, {
      pageWidth,
      margin: { top: 0, bottom: 0, left: 0, right: 0 },
      rtl: binding === 'right-to-left',
      blockOrigin: 0,
      unit: 'pt',
    })
  reportUnfilled(page, content.report)
  const unanswered = (link: IdmlLinkPlacement) => {
    content.report.add(content.report.unsupportedElements, 'link', link.location)
  }
  const children = [...drawnArt(page, style, content), ...drawnLinks(page, style, content, unanswered)]
  if (children.length === 0) return ''
  const size = `position:relative;inline-size:100%;block-size:${formatRoundedNumber(pageHeight)}pt`
  return `<div class="idml-art-page" style="${size}">${children.join('')}</div>`
}

export function artPages(context: ArtPageContext): { pages: ImportedPage[]; consumed: IdmlPage[] } {
  const { model, flows, storyPages, masters, report, conditions, asset, newId } = context
  const rtl = model.preferences.binding === 'right-to-left'
  const body = documentPages(model)
  const start = bodyStart(model, body)
  const content = { swatches: model.swatches ?? [], report, asset, cache: new Map<string, string | undefined>(), conditions }
  const kept = [...body.entries()].filter(
    ([ordinal, page]) =>
      page.stories.length === 0 && (ordinal < start || hasVisibleArt(page, conditions)) && !insideFlow(ordinal, flows, storyPages),
  )
  const pages = kept.map(([ordinal, page]): ImportedPage => {
    const hidden = page.showMasterItems === false
    const parent = masters.parentFor(page.appliedMaster, roleFor(page, rtl, ordinal), page.id, hidden)
    masters.visibility.judge(page, parent)
    const html = pageHtml(page, content, model)
    return { story: `page:${page.id}`, page: page.id, ordinal, parent, html: html ? identified(html, newId) : '' }
  })
  return { pages, consumed: kept.map(([, page]) => page) }
}

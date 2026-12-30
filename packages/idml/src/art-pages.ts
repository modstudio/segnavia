// A page no story reaches holds art or nothing. It becomes a designed page of its
// own when it has visible art, or lies before the body starts, so that front
// matter keeps its pages and numbering. A flowing chapter has no pages to hold one.
import type { ImportedPage } from './chapter-entries.ts'
import { documentPages, type PageUse, pageParent, roleFor } from './chapter-parents.ts'
import type { ConditionMapper } from './conditions.ts'
import { identified } from './imported-chapters.ts'
import type { MasterMapping } from './masters.ts'
import type { IdmlModel } from './model.ts'
import {
  type AssetResolver,
  drawnArt,
  drawnLinks,
  drawnPaths,
  type PathDrawings,
  type PlacedArtContext,
  reportUnfilled,
  showsArt,
} from './placed-art.ts'
import { formatRoundedNumber, positionedBoxStyle } from './positioned-box.ts'
import type { ReportCollector } from './report.ts'
import { bodyStartPage } from './section-numbering.ts'
import type { IdmlBounds, IdmlLinkPlacement, IdmlPage } from './types.ts'

interface ArtPageContext {
  model: IdmlModel
  /** The stories that flow as chapters or part openers. */
  flows: readonly string[]
  storyPages: Map<string, PageUse[]>
  masters: MasterMapping
  report: ReportCollector
  conditions: ConditionMapper
  resolve: AssetResolver
  newId: () => string
  paths?: PathDrawings | undefined
}

function insideFlow(ordinal: number, flows: readonly string[], storyPages: Map<string, PageUse[]>): boolean {
  return flows.some((story) => {
    const uses = storyPages.get(story) ?? []
    return uses.some((use) => use.ordinal < ordinal) && uses.some((use) => use.ordinal > ordinal)
  })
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
  const children = [
    ...drawnArt(page, style, content),
    ...drawnPaths(content.paths?.get(page) ?? [], style, content),
    ...drawnLinks(page, style, content, unanswered),
  ]
  if (children.length === 0) return ''
  const size = `position:relative;inline-size:100%;block-size:${formatRoundedNumber(pageHeight)}pt`
  return `<div class="idml-art-page" style="${size}">${children.join('')}</div>`
}

/** A page no story reaches, which no flowing chapter runs through. */
export function unreached(page: IdmlPage, ordinal: number, flows: readonly string[], storyPages: Map<string, PageUse[]>): boolean {
  return page.stories.length === 0 && !insideFlow(ordinal, flows, storyPages)
}

// A page is kept for the art it shows, or for lying ahead of the body.
export function keptPages({
  model,
  flows,
  storyPages,
  conditions,
  paths,
}: Pick<ArtPageContext, 'model' | 'flows' | 'storyPages' | 'conditions' | 'paths'>): [number, IdmlPage][] {
  const body = documentPages(model)
  const free = [...body.entries()].filter(([ordinal, page]) => unreached(page, ordinal, flows, storyPages))
  const shown = new Set(free.filter(([, page]) => showsArt(page, conditions, paths)).map(([ordinal]) => ordinal))
  const flowPages = [...flows.flatMap((story) => (storyPages.get(story) ?? []).map((use) => use.ordinal)), ...shown]
  const start = bodyStartPage({ sections: model.sections ?? [], pages: body, flowPages })
  return free.filter(([ordinal]) => shown.has(ordinal) || ordinal < start)
}

export function artPages(context: ArtPageContext): { pages: ImportedPage[]; consumed: IdmlPage[] } {
  const { model, masters, report, conditions, resolve, newId } = context
  const rtl = model.preferences.binding === 'right-to-left'
  const content = { swatches: model.swatches ?? [], report, resolve, conditions, paths: context.paths }
  const kept = keptPages(context)
  const pages = kept.map(([ordinal, page]): ImportedPage => {
    const parent = pageParent(page, roleFor(page, rtl, ordinal), masters)
    const html = pageHtml(page, content, model)
    return { kind: 'page', page: page.id, ordinal, parent, html: html ? identified(html, newId) : '' }
  })
  return { pages, consumed: kept.map(([, page]) => page) }
}

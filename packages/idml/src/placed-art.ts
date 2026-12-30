// Draws a page's art and linked files where the file places them.
import { findActiveContent, sanitize } from '@segnavia/html'
import { type ConditionMapper, conditionedHtml } from './conditions.ts'
import type { ReportCollector } from './report.ts'
import { artSvg } from './svg-path.ts'
import type { IdmlAssetMap, IdmlBounds, IdmlLinkPlacement, IdmlPage, IdmlSwatch } from './types.ts'

export interface PlacedArtContext {
  swatches: IdmlSwatch[]
  report: ReportCollector
  asset: IdmlAssetMap | undefined
  cache: Map<string, string | undefined>
  conditions: ConditionMapper | undefined
}

/** Where a box of the page is drawn, as an inline style. */
export type BoxStyle = (bounds: IdmlBounds) => string

function resolvedAsset(uri: string, { asset, cache, report }: PlacedArtContext): string | undefined {
  if (cache.has(uri)) return cache.get(uri)
  const markup = asset?.(uri)
  if (markup !== undefined) for (const finding of findActiveContent(markup)) report.strippedAsset(uri, finding)
  const clean = markup === undefined ? undefined : sanitize(markup)
  cache.set(uri, clean)
  return clean
}

/** Markup shown only where its item's layer is. */
export function layerHeld(html: string, layer: string | undefined, conditions: ConditionMapper | undefined): string {
  return conditionedHtml(html, conditions?.layer(layer) ?? [])
}

export function drawnArt(page: IdmlPage, style: BoxStyle, context: PlacedArtContext): string[] {
  const { swatches, report, conditions } = context
  return (page.art ?? []).map((art) => layerHeld(artSvg(art, swatches, style(art.bounds), report), art.layer, conditions))
}

/** A link the asset seam does not answer keeps its empty box, and is passed to `unanswered`. */
export function drawnLinks(
  page: IdmlPage,
  style: BoxStyle,
  context: PlacedArtContext,
  unanswered?: (link: IdmlLinkPlacement) => void,
): string[] {
  return (page.links ?? []).map((link) => {
    const markup = resolvedAsset(link.uri, context)
    if (markup === undefined) unanswered?.(link)
    return layerHeld(`<div style="${style(link.bounds)}">${markup ?? ''}</div>`, link.layer, context.conditions)
  })
}

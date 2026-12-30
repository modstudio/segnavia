// Draws a page's art and linked files where the file places them.
import { assetRefusalText } from '@segnavia/format'
import { findActiveContent, type SanitizeOptions, sanitizeNamingImages } from '@segnavia/html'
import { type ConditionMapper, conditionedHtml } from './conditions.ts'
import type { ReportCollector } from './report.ts'
import { artSvg } from './svg-path.ts'
import { paintsNothing } from './swatch-color.ts'
import type { IdmlAssetMap, IdmlBounds, IdmlLinkPlacement, IdmlPage, IdmlSwatch, ItemState } from './types.ts'

/** Markup for a linked URI, sanitized, or nothing where the host has none. */
export type AssetResolver = (uri: string) => string | undefined

/** One per import, so the host is asked once for each distinct URI. */
export function assetResolver(asset: IdmlAssetMap | undefined, report: ReportCollector, options: SanitizeOptions = {}): AssetResolver {
  const cache = new Map<string, string | undefined>()
  return (uri) => {
    if (cache.has(uri)) return cache.get(uri)
    const markup = asset?.(uri)
    const clean = markup === undefined ? undefined : reportedClean(uri, markup, report, options)
    cache.set(uri, clean)
    return clean
  }
}

// The clean markup, with everything taken out of it recorded under the linked URI.
function reportedClean(uri: string, markup: string, report: ReportCollector, options: SanitizeOptions): string {
  const { html, imageRefusals } = sanitizeNamingImages(markup, options)
  const findings = findActiveContent(markup, options)
  for (const finding of findings) report.strippedAsset(uri, finding)
  for (const refusal of imageRefusals) {
    const text = assetRefusalText(refusal)
    if (findings.some((finding) => finding.includes(text))) continue
    // Not every message quotes its address, so it leads where it is missing.
    report.strippedAsset(uri, text.includes(refusal.url) ? text : `${refusal.url}: ${text}`)
  }
  return html
}

export interface PlacedArtContext {
  swatches: IdmlSwatch[]
  report: ReportCollector
  resolve: AssetResolver
  conditions: ConditionMapper | undefined
  paths?: PathDrawings | undefined
}

/** One type on a path, ready to be set in a box of its page. */
export interface PathDrawing {
  bounds: IdmlBounds
  layer?: string
  markup(style: string): string
}

export type PathDrawings = ReadonlyMap<IdmlPage, PathDrawing[]>

export function drawnPaths(drawings: readonly PathDrawing[], style: BoxStyle, context: PlacedArtContext): string[] {
  return drawings.map((drawing) => layerHeld(drawing.markup(style(drawing.bounds)), drawing.layer, context.conditions))
}

/** Where a box of the page is drawn, as an inline style. */
export type BoxStyle = (bounds: IdmlBounds) => string

/** An item switched off draws nothing. */
export const isSwitchedOn = (item: ItemState): boolean => !item.hidden

const layerConditions = (layer: string | undefined, conditions: ConditionMapper | undefined) => conditions?.layer(layer) ?? []

/** Says whether an item is on a layer the file shows. */
export function shownOn(conditions: ConditionMapper | undefined): (item: { layer?: string }) => boolean {
  return (item) => layerConditions(item.layer, conditions).length === 0
}

/** Markup shown only where its item's layer is. */
export function layerHeld(html: string, layer: string | undefined, conditions: ConditionMapper | undefined): string {
  return conditionedHtml(html, layerConditions(layer, conditions))
}

/**
 * Whether the page has art that shows as exported: anything placed on a shown layer,
 * drawable or not. Switched-off items never reach a page.
 */
export function showsArt(page: IdmlPage, conditions: ConditionMapper | undefined, paths?: PathDrawings): boolean {
  const placed = [...(page.art ?? []), ...(page.links ?? []), ...(page.unmapped ?? []), ...(paths?.get(page) ?? [])]
  return placed.some(shownOn(conditions))
}

// An unfilled shape keeps its outline only in the file, so nothing of it is drawn.
export function reportUnfilled(page: IdmlPage, report: ReportCollector): void {
  for (const polygon of (page.art ?? []).flatMap((art) => art.polygons)) {
    if (paintsNothing(polygon.fill)) report.add(report.unsupportedElements, 'unfilled Polygon', polygon.location)
  }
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
    const markup = context.resolve(link.uri)
    if (markup === undefined) unanswered?.(link)
    return layerHeld(`<div style="${style(link.bounds)}">${markup ?? ''}</div>`, link.layer, context.conditions)
  })
}

// The art of a chapter's opening page as one image, the form a section opener takes.
import type { BookSection } from '@segnavia/format'
import serialize from 'dom-serializer'
import { type Element, isTag, isText } from 'domhandler'
import { parseDocument } from 'htmlparser2'
import type { ConditionMapper } from './conditions.ts'
import { type PlacedArtContext, shownOn } from './placed-art.ts'
import { formatRoundedNumber } from './positioned-box.ts'
import { artPaths } from './svg-path.ts'
import type { IdmlArtPlacement, IdmlBounds, IdmlLinkPlacement, IdmlPage } from './types.ts'

export type SectionOpener = NonNullable<BookSection['opener']>

// An image inherits no colour from the page around it, so art of unresolved colour states its own.
const INK = '#000000'

/** What an opener is made of: a page's drawn art and linked files. */
export function openerItems(page: IdmlPage): (IdmlArtPlacement | IdmlLinkPlacement)[] {
  return [...(page.art ?? []), ...(page.links ?? [])]
}

/** Why a page's art cannot be carried as one image. */
export type ArtworkRefusal = 'missing asset' | 'address not data' | 'art with no area'

/** Whether the page has art to open a chapter with, on a layer the file shows. */
export function hasOpenerArt(page: IdmlPage, conditions: ConditionMapper | undefined): boolean {
  return openerItems(page).some(shownOn(conditions))
}

const svgSource = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`

// An image is read as XML on its own, so it declares what inline markup may leave out.
function standaloneSvg(svg: Element): string {
  svg.attribs = { xmlns: 'http://www.w3.org/2000/svg', 'xmlns:xlink': 'http://www.w3.org/1999/xlink', color: INK, ...svg.attribs }
  return serialize(svg, { xmlMode: true, encodeEntities: 'utf8' })
}

/** The address of an image the asset seam's markup stands for: one `img`, or one `svg`. */
function markupSource(markup: string): string | undefined {
  const nodes = parseDocument(markup, { xmlMode: true }).children.filter((node) => !isText(node) || node.data.trim())
  const [root, ...rest] = nodes
  if (!root || !isTag(root) || rest.length > 0) return undefined
  if (root.name === 'svg') return standaloneSvg(root)
  const src = root.name === 'img' ? root.attribs['src']?.trim() : ''
  return src === '' ? undefined : src
}

function linkSource(link: IdmlLinkPlacement, context: PlacedArtContext): string | undefined {
  const markup = context.resolve(link.uri)
  const source = markup === undefined ? undefined : markupSource(markup)
  return source?.startsWith('<') ? svgSource(source) : source
}

function union(boxes: IdmlBounds[]): IdmlBounds {
  return {
    left: Math.min(...boxes.map((box) => box.left)),
    top: Math.min(...boxes.map((box) => box.top)),
    right: Math.max(...boxes.map((box) => box.right)),
    bottom: Math.max(...boxes.map((box) => box.bottom)),
  }
}

function embedded(src: string, bounds: IdmlBounds, origin: IdmlBounds): string {
  const x = formatRoundedNumber(bounds.left - origin.left)
  const y = formatRoundedNumber(bounds.top - origin.top)
  const size = `width="${formatRoundedNumber(bounds.right - bounds.left)}" height="${formatRoundedNumber(bounds.bottom - bounds.top)}"`
  const href = src.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
  return `<image x="${x}" y="${y}" ${size} href="${href}"/>`
}

/**
 * The page's shown art as an opener's artwork and height. A lone linked file keeps the
 * address the host gave; several items become one SVG, which can only hold a linked
 * file carried as data.
 */
export function openerArtwork(page: IdmlPage, context: PlacedArtContext): SectionOpener | ArtworkRefusal {
  const shown = shownOn(context.conditions)
  const art = (page.art ?? []).filter(shown)
  const links = (page.links ?? []).filter(shown).map((link) => ({ link, src: linkSource(link, context) }))
  const sources = links.flatMap(({ link, src }) => (src ? [{ bounds: link.bounds, src }] : []))
  const lone = art.length === 0 && sources.length === 1
  if (sources.length < links.length) return 'missing asset'
  if (!lone && sources.some(({ src }) => !src.startsWith('data:'))) return 'address not data'
  const bounds = union([...art, ...sources].map((item) => item.bounds))
  const width = formatRoundedNumber(bounds.right - bounds.left)
  const height = formatRoundedNumber(bounds.bottom - bounds.top)
  if (!(Number(width) > 0 && Number(height) > 0)) return 'art with no area'
  const [only] = sources
  if (lone && only) return { artwork: { src: only.src }, height: `${height}pt` }
  const paths = art.flatMap((group) => artPaths(group, context, [bounds.left, bounds.top], INK))
  const images = sources.map((source) => embedded(source.src, source.bounds, bounds))
  const size = `viewBox="0 0 ${width} ${height}" width="${width}pt" height="${height}pt"`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" color="${INK}" ${size}>${[...paths, ...images].join('')}</svg>`
  return { artwork: { src: svgSource(svg) }, height: `${height}pt` }
}

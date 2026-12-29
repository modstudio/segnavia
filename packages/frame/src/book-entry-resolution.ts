import {
  type AsOfDay,
  type Book,
  type BookItem,
  bookSections,
  isPart,
  isPlacedSection,
  type PlacedSection,
  type PreflightEntry,
  type PreflightProfile,
  pageOrPrintedFromDocument,
} from '@segnavia/format'
import {
  PLACED_PDF_SOURCES,
  PLACEMENT_ATTRIBUTES,
  type PlacementsOptions,
  parseDocument,
  placementCropEdges,
  resolvePageHtml,
  resolvePlacements,
} from '@segnavia/html'
import type { ResolvedAsset } from './board-policy.ts'
import { bookPlacementWidth } from './placement-resolution.ts'
import { escapeHtml } from './svg.ts'

export function openerArtworkEntries(book: Book, profile: PreflightProfile): PreflightEntry[] {
  if (profile['opener-artwork'] === 'off') return []
  return bookSections(book).flatMap(({ entry, id }): PreflightEntry[] => {
    if (!('opener' in entry) || !entry.opener || entry.opener.artwork?.src.trim()) return []
    return [
      {
        check: 'opener-artwork',
        subject: id,
        message: 'Section opener has no artwork. Provide opener.artwork.src or turn off opener-artwork for a text opener.',
      },
    ]
  })
}

const [MEDIA_ATTRIBUTE, PAGE_ATTRIBUTE, BOX_ATTRIBUTE, CROP_ATTRIBUTE] = PLACEMENT_ATTRIBUTES

function placedImage(placement: PlacedSection['placement']): string {
  const crop = placementCropEdges(placement.crop)
  const attributes = [
    `${MEDIA_ATTRIBUTE}="${escapeHtml(placement.address)}"`,
    placement.page === undefined ? undefined : `${PAGE_ATTRIBUTE}="${escapeHtml(String(placement.page))}"`,
    placement.box === undefined ? undefined : `${BOX_ATTRIBUTE}="${placement.box}"`,
    crop === undefined ? undefined : `${CROP_ATTRIBUTE}="${escapeHtml(crop)}"`,
    placement.alt === undefined ? undefined : `alt="${escapeHtml(placement.alt.text)}"`,
    placement.fit === undefined ? undefined : `style="object-fit:${placement.fit}"`,
  ].filter((attribute): attribute is string => attribute !== undefined)
  return `<img ${attributes.join(' ')}>`
}

function designed(entry: PlacedSection, html: string): BookItem {
  const { placement, kind, ...fields } = entry
  return { ...fields, kind: 'designed', pages: [{ html }] }
}

async function resolvePlaced(
  entry: PlacedSection,
  options: PlacementsOptions<ResolvedAsset>,
  purpose: 'screen' | 'print',
  width: number,
  signal: AbortSignal,
  day?: AsOfDay,
): Promise<BookItem> {
  const placement = entry.placement
  let answer: ResolvedAsset | undefined
  try {
    answer = await options.resolve(placement, { purpose, width, signal, day })
  } catch (error) {
    return designed(
      entry,
      await resolvePlacements(placedImage(placement), {
        resolvePlacement: async () => {
          throw error
        },
        report: options.report,
        purpose,
        width,
        signal,
        day,
        pdfSources: options[PLACED_PDF_SOURCES],
      }),
    )
  }
  if (answer?.kind === 'page') return designed(entry, resolvePageHtml(pageOrPrintedFromDocument(parseDocument(answer.page))).html)
  const html = await resolvePlacements(placedImage(placement), {
    resolvePlacement: async () => answer,
    report: options.report,
    purpose,
    width,
    signal,
    day,
    pdfSources: options[PLACED_PDF_SOURCES],
  })
  return designed(entry, html)
}

async function resolveItem(
  book: Book,
  item: BookItem,
  options: PlacementsOptions<ResolvedAsset>,
  purpose: 'screen' | 'print',
  signal: AbortSignal,
  day?: AsOfDay,
): Promise<BookItem> {
  if (isPart(item))
    return { ...item, children: await Promise.all(item.children.map((child) => resolveItem(book, child, options, purpose, signal, day))) }
  if (!isPlacedSection(item)) return item
  return resolvePlaced(item, options, purpose, bookPlacementWidth(book, item.pageGeometry), signal, day)
}

function firstPlacedPath(book: Book): (string | number)[] | undefined {
  const visit = (items: BookItem[], path: (string | number)[]): (string | number)[] | undefined => {
    for (const [index, item] of items.entries()) {
      const itemPath = [...path, index]
      if (isPlacedSection(item)) return itemPath
      if (isPart(item)) {
        const nested = visit(item.children, [...itemPath, 'children'])
        if (nested) return nested
      }
    }
    return undefined
  }
  return visit(book.frontMatter, ['frontMatter']) ?? visit(book.body, ['body']) ?? visit(book.endMatter, ['endMatter'])
}

export async function resolveBookEntries(
  book: Book,
  options: PlacementsOptions<ResolvedAsset> | undefined,
  purpose: 'screen' | 'print',
  signal: AbortSignal,
  day?: AsOfDay,
): Promise<Book> {
  const placedPath = firstPlacedPath(book)
  if (!options && !placedPath) return book
  if (!options && purpose === 'print') {
    throw new Error(`${placedPath?.join('.')} is a placed entry; pass placements to resolve placed entries`)
  }
  const activeOptions =
    options ??
    ({
      resolve: async () => undefined,
    } satisfies PlacementsOptions<ResolvedAsset>)
  const [frontMatter, body, endMatter] = await Promise.all([
    Promise.all(book.frontMatter.map((item) => resolveItem(book, item, activeOptions, purpose, signal, day))),
    Promise.all(book.body.map((item) => resolveItem(book, item, activeOptions, purpose, signal, day))),
    Promise.all(book.endMatter.map((item) => resolveItem(book, item, activeOptions, purpose, signal, day))),
  ])
  return { ...book, frontMatter, body, endMatter }
}

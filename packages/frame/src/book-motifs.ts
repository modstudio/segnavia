import type { AsOfDay, BookView, FontFailure, PageWidths, PreflightEntry, PreflightProfile } from '@segnavia/format'
import { openerArtworkEntries } from './book-entry-resolution.ts'
import {
  bookViewMotifRefusal,
  expandBookViewLogoMotifs,
  expandFrameBookView,
  type MotifsOptions,
  type PlacementsOptions,
} from './motif-expansion.ts'
import { expandedBookFontCss, type ResolveFontsOptions, refuseMissingFontSource } from './page-fonts.ts'

export function prepareBookViewWithoutSources(
  view: BookView,
  profile?: PreflightProfile,
): {
  view: BookView
  css: string
  failures: FontFailure[]
  preflight: PreflightEntry[]
} {
  view = expandBookViewLogoMotifs(view)
  const refusal = bookViewMotifRefusal(view)
  if (refusal) throw refusal
  const place = view.title ? `book ${JSON.stringify(view.title)}` : 'book'
  refuseMissingFontSource(view.style?.fonts ?? {}, [], place)
  return { view, css: '', failures: [], preflight: openerArtworkEntries(view, profile) }
}

export async function prepareBookView(
  view: BookView,
  motifs: MotifsOptions | undefined,
  fonts: ResolveFontsOptions | undefined,
  signal: AbortSignal,
  placements?: PlacementsOptions,
  pageWidths?: PageWidths,
  day?: AsOfDay,
  profile?: PreflightProfile,
): Promise<{ view: BookView; css: string; failures: FontFailure[]; preflight: PreflightEntry[] }> {
  if (!motifs && !fonts && !placements) return prepareBookViewWithoutSources(view, profile)
  if (!motifs && !placements) view = expandBookViewLogoMotifs(view)
  if (!motifs) {
    const refusal = bookViewMotifRefusal(view)
    if (refusal) throw refusal
  }
  const expanded =
    motifs || placements
      ? await expandFrameBookView(view, motifs, signal, placements, pageWidths, day, profile)
      : { book: view, fonts: [], preflight: openerArtworkEntries(view, profile) }
  const { css, failures } = await expandedBookFontCss(expanded, fonts, signal)
  return { view: expanded.book, css, failures, preflight: expanded.preflight ?? [] }
}

import {
  fitPage,
  type Imposed,
  type ImpositionPlacement,
  type Page,
  type PagePlacementLayout,
  type PageWidths,
  PX_PER_MM,
  pagePlacementLayout,
} from '@segnavia/format'
import { pdfBox } from './pdf-geometry.ts'

export interface PiecePlacement {
  placement: ImpositionPlacement
  layout: PagePlacementLayout
}

export interface PieceGroup {
  key: string
  page: number
  placements: PiecePlacement[]
}

export interface PieceGeometry {
  viewport: { width: number; height: number }
  pdf: { width: string; height: string }
  // Millimeters Chromium was asked to print; fluid pieces use the paper box, others the CSS piece.
  paper: { width: number; height: number }
  padding?: ImpositionPlacement['bleed']
}

// An inset piece is padded by its own placement's bleed, so the bleed is part of what it renders.
const geometryKey = (page: number, layout: PagePlacementLayout, placement: ImpositionPlacement) =>
  JSON.stringify([page, layout.piece.width, layout.piece.height, layout.inset ? placement.bleed : null])

export function groupPieces(
  pages: Array<Pick<Page, 'size'>>,
  imposed: Imposed,
  mode: 'contain' | 'cover',
  pageWidths?: PageWidths,
): PieceGroup[] {
  const groups = new Map<string, PieceGroup>()
  for (const placement of imposed.placements) {
    const page = pages[placement.page]
    if (!page) throw new RangeError(`The placement names missing page ${placement.page}.`)
    const fit = fitPage(page, placement, mode, pageWidths)
    const layout = pagePlacementLayout(page.size, placement, fit)
    const key = geometryKey(placement.page, layout, placement)
    const group = groups.get(key) ?? { key, page: placement.page, placements: [] }
    group.placements.push({ placement, layout })
    groups.set(key, group)
  }
  return [...groups.values()]
}

export function pieceGeometry(item: PiecePlacement): PieceGeometry {
  const { placement, layout } = item
  if (layout.kind === 'fluid') {
    return {
      viewport: { width: Math.round(layout.piece.width), height: Math.round(layout.piece.height) },
      pdf: { width: `${layout.paper.width}mm`, height: `${layout.paper.height}mm` },
      paper: { width: layout.paper.width, height: layout.paper.height },
      padding: layout.inset ? placement.bleed : undefined,
    }
  }
  return {
    viewport: { width: layout.piece.width, height: Math.round(layout.piece.height) },
    pdf: { width: `${layout.piece.width}px`, height: `${layout.piece.height}px` },
    paper: { width: layout.piece.width / PX_PER_MM, height: layout.piece.height / PX_PER_MM },
  }
}

export function placementPdfGeometry(
  placement: ImpositionPlacement,
  layout: PagePlacementLayout,
  paperHeight: number,
): { draw: { x: number; y: number; width: number; height: number }; clip: { x: number; y: number; width: number; height: number } } {
  return {
    draw: pdfBox(layout.paper, paperHeight),
    clip: pdfBox(placement.bleedBox, paperHeight),
  }
}

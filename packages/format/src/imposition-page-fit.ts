import type { ImpositionPlacement, MillimeterEdges } from './imposition.ts'
import { type Page, type PageWidths, resolvePageWidth } from './page.ts'
import { type PaperBox, PX_PER_MM, paperPixels, printBoxes, roundMillimeters, sheetMm } from './paper.ts'
import type { Print } from './print.ts'

export interface PageFit {
  flow: boolean
  width: number
  height: number | null
  scale: number
  x: number
  y: number
  bands: { inline: number; block: number }
  crop: MillimeterEdges
  differs: boolean
}

export type PagePlacementKind = 'fluid' | 'growing' | 'fixed'

export interface PagePlacementLayout {
  kind: PagePlacementKind
  piece: { width: number; height: number }
  inset: boolean
  paper: PaperBox
}

const zeroCrop = () => ({ top: 0, right: 0, bottom: 0, left: 0 })

function trimDiffers(page: { print?: Print | undefined }, placement: ImpositionPlacement): boolean {
  if (!page.print) return false
  const trim = sheetMm(page.print)
  return Math.abs(trim.width - placement.trim.width) > 0.01 || Math.abs(trim.height - placement.trim.height) > 0.01
}

function fitFlowPage(size: Page['size'], placement: ImpositionPlacement, pageWidths: PageWidths | undefined, differs: boolean): PageFit {
  const resolved = resolvePageWidth(size, pageWidths)
  if (size.width === 'full') {
    return {
      flow: true,
      width: placement.bleedBox.width * PX_PER_MM,
      height: null,
      scale: 1,
      x: placement.bleedBox.x,
      y: placement.bleedBox.y,
      bands: { inline: 0, block: 0 },
      crop: zeroCrop(),
      differs,
    }
  }
  const named = typeof size.width === 'string'
  const width = named ? Math.min(resolved.viewportWidth, placement.trim.width * PX_PER_MM) : resolved.viewportWidth
  const scale = named ? 1 : (placement.trim.width * PX_PER_MM) / width
  const inline = named ? (placement.trim.width - width / PX_PER_MM) / 2 : 0
  return {
    flow: true,
    width,
    height: null,
    scale,
    x: roundMillimeters(placement.trim.x + inline),
    y: placement.trim.y,
    bands: { inline: 0, block: 0 },
    crop: zeroCrop(),
    differs,
  }
}

function fitContainedPage(size: Extract<Page['size'], { height: number }>, placement: ImpositionPlacement, differs: boolean): PageFit {
  const scale = Math.min((placement.trim.width * PX_PER_MM) / size.width, (placement.trim.height * PX_PER_MM) / size.height)
  const width = (size.width * scale) / PX_PER_MM
  const height = (size.height * scale) / PX_PER_MM
  const inline = (placement.trim.width - width) / 2
  const block = (placement.trim.height - height) / 2
  return {
    flow: false,
    width: size.width,
    height: size.height,
    scale,
    x: roundMillimeters(placement.trim.x + inline),
    y: roundMillimeters(placement.trim.y + block),
    bands: { inline: roundMillimeters(inline), block: roundMillimeters(block) },
    crop: zeroCrop(),
    differs,
  }
}

function fitCoveredPage(size: Extract<Page['size'], { height: number }>, placement: ImpositionPlacement, differs: boolean): PageFit {
  const horizontalBleed = Math.max(placement.bleed.left, placement.bleed.right)
  const verticalBleed = Math.max(placement.bleed.top, placement.bleed.bottom)
  const scale = Math.max(
    ((placement.trim.width + horizontalBleed * 2) * PX_PER_MM) / size.width,
    ((placement.trim.height + verticalBleed * 2) * PX_PER_MM) / size.height,
  )
  const width = (size.width * scale) / PX_PER_MM
  const height = (size.height * scale) / PX_PER_MM
  const x = placement.trim.x + (placement.trim.width - width) / 2
  const y = placement.trim.y + (placement.trim.height - height) / 2
  return {
    flow: false,
    width: size.width,
    height: size.height,
    scale,
    x: roundMillimeters(x),
    y: roundMillimeters(y),
    bands: { inline: 0, block: 0 },
    crop: {
      top: roundMillimeters(Math.max(0, placement.bleedBox.y - y)),
      right: roundMillimeters(Math.max(0, x + width - placement.bleedBox.x - placement.bleedBox.width)),
      bottom: roundMillimeters(Math.max(0, y + height - placement.bleedBox.y - placement.bleedBox.height)),
      left: roundMillimeters(Math.max(0, placement.bleedBox.x - x)),
    },
    differs,
  }
}

export function fitPage(
  page: { size: Page['size']; print?: Print | undefined },
  placement: ImpositionPlacement,
  fit: 'contain' | 'cover',
  pageWidths?: PageWidths,
): PageFit {
  const differs = trimDiffers(page, placement)
  if (page.size.height === 'auto') return fitFlowPage(page.size, placement, pageWidths, differs)
  return fit === 'contain' ? fitContainedPage(page.size, placement, differs) : fitCoveredPage(page.size, placement, differs)
}

export function pagePlacementLayout(size: Page['size'], placement: ImpositionPlacement, fit: PageFit): PagePlacementLayout {
  if (size.width === 'full') {
    return {
      kind: 'fluid',
      piece: { width: placement.bleedBox.width * PX_PER_MM, height: placement.bleedBox.height * PX_PER_MM },
      inset: true,
      paper: placement.bleedBox,
    }
  }
  if (size.height === 'auto') {
    return {
      kind: 'growing',
      piece: { width: fit.width, height: (placement.trim.height * PX_PER_MM) / fit.scale },
      inset: false,
      paper: { x: fit.x, y: fit.y, width: (fit.width * fit.scale) / PX_PER_MM, height: placement.trim.height },
    }
  }
  return {
    kind: 'fixed',
    piece: { width: size.width, height: size.height },
    inset: false,
    paper: {
      x: fit.x,
      y: fit.y,
      width: (size.width * fit.scale) / PX_PER_MM,
      height: (size.height * fit.scale) / PX_PER_MM,
    },
  }
}

export function printedPagePlacementMm(
  print: Print,
  placement: ImpositionPlacement,
): { piece: { width: number; height: number }; paper: { x: number; y: number; width: number; height: number } } {
  const boxes = printBoxes(print)
  const trimOffset = { x: boxes.trim.x - boxes.bleedBox.x, y: boxes.trim.y - boxes.bleedBox.y }
  return {
    piece: { width: boxes.bleedBox.width, height: boxes.bleedBox.height },
    paper: {
      x: roundMillimeters(placement.trim.x - trimOffset.x),
      y: roundMillimeters(placement.trim.y - trimOffset.y),
      width: boxes.bleedBox.width,
      height: boxes.bleedBox.height,
    },
  }
}

export function printedPagePlacementLayout(print: Print, placement: ImpositionPlacement): PagePlacementLayout {
  const geometry = printedPagePlacementMm(print, placement)
  return {
    kind: 'fixed',
    piece: { width: paperPixels(geometry.piece.width), height: paperPixels(geometry.piece.height) },
    inset: false,
    paper: geometry.paper,
  }
}

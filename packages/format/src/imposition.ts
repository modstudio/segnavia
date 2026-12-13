import { foldCellPages, foldPageCountMessage } from './fold.ts'
import { refuseSafe } from './imposition-fit.ts'
import { impositionPlacementBoxes } from './imposition-placement-boxes.ts'
import type { PiecePress } from './imposition-press.ts'
import type { Imposition } from './imposition-schema.ts'
import type { PaperBox } from './paper.ts'
import { roundMillimeters, sheetMm, toMillimeters } from './paper.ts'

export interface MillimeterEdges {
  top: number
  right: number
  bottom: number
  left: number
}

export interface ImpositionPlacement {
  page: number
  paper: number
  side: 'front' | 'back'
  column: number
  row: number
  trim: PaperBox
  bleed: MillimeterEdges
  bleedBox: PaperBox
  safeBox: PaperBox
  clipped: ('top' | 'right' | 'bottom' | 'left')[]
}

export interface Imposed {
  paper: { width: number; height: number }
  papers: number
  sides: 1 | 2
  placements: ImpositionPlacement[]
}

export {
  fitPage,
  type PageFit,
  type PagePlacementKind,
  type PagePlacementLayout,
  pagePlacementLayout,
  printedPagePlacementLayout,
  printedPagePlacementMm,
} from './imposition-page-fit.ts'

function columnWidthsMm(imposition: Imposition): number[] {
  if (imposition.fold) return (imposition.panels ?? []).map((width) => toMillimeters(width, imposition.unit))
  return Array.from({ length: imposition.columns }, () => toMillimeters(imposition.cell.width ?? 0, imposition.unit))
}

function columnXMm(imposition: Imposition, column: number, widths: number[], paperWidth: number): number {
  const mm = (value: number) => toMillimeters(value, imposition.unit)
  const gap = mm(imposition.gap.column)
  if (imposition.dir === 'rtl') {
    let x = paperWidth - mm(imposition.margin.right)
    for (let index = 0; index <= column; index += 1) x -= widths[index] ?? 0
    for (let index = 0; index < column; index += 1) x -= gap
    return x
  }
  let x = mm(imposition.margin.left)
  for (let index = 0; index < column; index += 1) x += (widths[index] ?? 0) + gap
  return x
}

export { type PiecePress, sharedImpositionPress } from './imposition-press.ts'

interface PlacementInput {
  imposition: Imposition
  paper: number
  cell: number
  page: number
  paperSize: Imposed['paper']
  press: PiecePress
}

function placementAt({ imposition, paper, cell, page, paperSize, press }: PlacementInput): ImpositionPlacement {
  const mm = (value: number) => toMillimeters(value, imposition.unit)
  const column = cell % imposition.columns
  const row = Math.floor(cell / imposition.columns)
  const physicalColumn = imposition.dir === 'rtl' ? imposition.columns - column - 1 : column
  const widths = columnWidthsMm(imposition)
  const cellWidth = widths[column] ?? mm(imposition.cell.width ?? 0)
  const cellHeight = mm(imposition.cell.height)
  const columnGap = mm(imposition.gap.column)
  const rowGap = mm(imposition.gap.row)
  const x = columnXMm(imposition, column, widths, paperSize.width)
  const y = mm(imposition.margin.top) + row * (cellHeight + rowGap)
  const requested = press.bleed ?? 0
  const bleed = {
    top: Math.min(requested, row > 0 ? rowGap / 2 : y),
    right: Math.min(requested, physicalColumn < imposition.columns - 1 ? columnGap / 2 : Math.max(0, paperSize.width - x - cellWidth)),
    bottom: Math.min(requested, row < imposition.rows - 1 ? rowGap / 2 : Math.max(0, paperSize.height - y - cellHeight)),
    left: Math.min(requested, physicalColumn > 0 ? columnGap / 2 : Math.max(0, x)),
  }
  const clipped = (['top', 'right', 'bottom', 'left'] as const).filter((side) => bleed[side] < requested)
  const trim = {
    x: roundMillimeters(x),
    y: roundMillimeters(y),
    width: roundMillimeters(cellWidth),
    height: roundMillimeters(cellHeight),
  }
  const roundedBleed = {
    top: roundMillimeters(bleed.top),
    right: roundMillimeters(bleed.right),
    bottom: roundMillimeters(bleed.bottom),
    left: roundMillimeters(bleed.left),
  }
  const safe = press.safe ?? 0
  return {
    page,
    paper,
    side: 'front',
    column,
    row,
    trim,
    bleed: roundedBleed,
    ...impositionPlacementBoxes({ x, y, width: cellWidth, height: cellHeight, bleed, safe }),
    clipped,
  }
}

const mirrorBox = (box: PaperBox, paper: Imposed['paper'], axis: 'x' | 'y'): PaperBox =>
  axis === 'x'
    ? { ...box, x: roundMillimeters(paper.width - box.x - box.width) }
    : { ...box, y: roundMillimeters(paper.height - box.y - box.height) }

const EDGE_ORDER = ['top', 'right', 'bottom', 'left'] as const

function mirrorEdge(edge: (typeof EDGE_ORDER)[number], axis: 'x' | 'y'): (typeof EDGE_ORDER)[number] {
  if (axis === 'x') return edge === 'left' ? 'right' : edge === 'right' ? 'left' : edge
  return edge === 'top' ? 'bottom' : edge === 'bottom' ? 'top' : edge
}

function mirrorEdges(edges: MillimeterEdges, axis: 'x' | 'y'): MillimeterEdges {
  const mirrored = { ...edges }
  for (const edge of EDGE_ORDER) mirrored[mirrorEdge(edge, axis)] = edges[edge]
  return mirrored
}

export function mirrorPlacement(
  front: ImpositionPlacement,
  paper: Imposed['paper'],
  flip: Imposition['flip'],
  page = front.page,
): ImpositionPlacement {
  const portrait = paper.width <= paper.height
  const axis = (flip === 'long') === portrait ? 'x' : 'y'
  const mirroredClipped = new Set(front.clipped.map((edge) => mirrorEdge(edge, axis)))
  return {
    ...front,
    page,
    side: 'back',
    trim: mirrorBox(front.trim, paper, axis),
    bleed: mirrorEdges(front.bleed, axis),
    bleedBox: mirrorBox(front.bleedBox, paper, axis),
    safeBox: mirrorBox(front.safeBox, paper, axis),
    clipped: EDGE_ORDER.filter((edge) => mirroredClipped.has(edge)),
  }
}

interface PieceAssignment {
  paper: number
  cell: number
  piece: number
}

function assignPieces(imposition: Imposition, pieces: number, papers: number): PieceAssignment[] {
  const cells = imposition.columns * imposition.rows
  const assignments: PieceAssignment[] = []
  let piece = 0
  for (let paperIndex = 0; paperIndex < papers; paperIndex += 1) {
    const firstCell = paperIndex === 0 ? imposition.skip : 0
    for (let cell = firstCell; cell < cells; cell += 1) {
      const assignedPiece = imposition.fill === 'repeat' ? paperIndex : piece
      if (assignedPiece >= pieces) break
      assignments.push({ paper: paperIndex, cell, piece: assignedPiece })
      if (imposition.fill === 'sequence') piece += 1
    }
  }
  return assignments
}

interface AssignmentExpansion {
  imposition: Imposition
  assignments: PieceAssignment[]
  pageCount: number
  paper: Imposed['paper']
  press: PiecePress
}

function expandAssignments({ imposition, assignments, pageCount, paper, press }: AssignmentExpansion): ImpositionPlacement[] {
  const placements: ImpositionPlacement[] = []
  let currentPaper = -1
  let fronts: ImpositionPlacement[] = []
  let backs: ImpositionPlacement[] = []
  const flush = () => {
    placements.push(...fronts, ...backs)
    fronts = []
    backs = []
  }
  for (const assignment of assignments) {
    if (assignment.paper !== currentPaper) {
      flush()
      currentPaper = assignment.paper
    }
    const frontPage = imposition.sides === 'two' ? assignment.piece * 2 : assignment.piece
    const front = placementAt({ imposition, paper: assignment.paper, cell: assignment.cell, page: frontPage, paperSize: paper, press })
    fronts.push(front)
    if (imposition.sides === 'two' && frontPage + 1 < pageCount) backs.push(mirrorPlacement(front, paper, imposition.flip, frontPage + 1))
  }
  flush()
  return placements
}

function imposeFold(imposition: Imposition, pageCount: number, paper: Imposed['paper'], press: PiecePress): Imposed {
  const fold = imposition.fold
  if (!fold) throw new Error('imposeFold requires a fold')
  const columns = imposition.columns
  if (pageCount !== columns * 2) throw new Error(foldPageCountMessage(fold, pageCount, columns))
  const cells = foldCellPages(fold, columns)
  const fronts: ImpositionPlacement[] = []
  const backs: ImpositionPlacement[] = []
  for (const [cell, pages] of cells.entries()) {
    const front = placementAt({ imposition, paper: 0, cell, page: pages.front, paperSize: paper, press })
    fronts.push(front)
    backs.push(mirrorPlacement(front, paper, imposition.flip, pages.back))
  }
  return { paper, papers: 1, sides: 2, placements: [...fronts, ...backs] }
}

export function gridPlacements(
  imposition: Imposition,
  press: PiecePress = {},
): { paper: Imposed['paper']; placements: ImpositionPlacement[] } {
  const paper = sheetMm({ paper: imposition.paper, orientation: imposition.orientation })
  const cells = imposition.columns * imposition.rows
  return {
    paper,
    placements: Array.from({ length: cells }, (_, cell) => placementAt({ imposition, paper: 0, cell, page: 0, paperSize: paper, press })),
  }
}

export function impose(imposition: Imposition, pageCount: number, press: PiecePress = {}): Imposed {
  if (!Number.isInteger(pageCount) || pageCount < 0)
    throw new RangeError(`pageCount must be a nonnegative integer; received ${String(pageCount)}`)
  const safeIssues: string[] = []
  const widths = columnWidthsMm(imposition)
  refuseSafe({ addIssue: (issue) => safeIssues.push(issue.message) }, press.safe ?? 0, {
    width: Math.min(...widths),
    height: toMillimeters(imposition.cell.height, imposition.unit),
  })
  if (safeIssues.length > 0) throw new RangeError(safeIssues.join('; '))
  const paper = sheetMm({ paper: imposition.paper, orientation: imposition.orientation })
  const sides = imposition.sides === 'two' ? 2 : 1
  if (imposition.fold) return imposeFold(imposition, pageCount, paper, press)
  if (pageCount === 0) return { paper, papers: 0, sides, placements: [] }
  const cells = imposition.columns * imposition.rows
  const pieces = imposition.sides === 'two' ? Math.ceil(pageCount / 2) : pageCount
  const papers = imposition.fill === 'repeat' ? pieces : Math.ceil((pieces + imposition.skip) / cells)
  const placements = expandAssignments({
    imposition,
    assignments: assignPieces(imposition, pieces, papers),
    pageCount,
    paper,
    press,
  })
  return { paper, papers, sides, placements }
}

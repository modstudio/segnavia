import { gridPlacements, type ImpositionPlacement } from './imposition.ts'
import type { Imposition } from './imposition-schema.ts'
import { MARK_GAP_MM, MARK_LENGTH_MM, type MarkSegment, roundMillimeters, unionBoxes } from './paper.ts'

export const MIN_MARK_LENGTH_MM = 2
export type ImpositionMarkEdge = 'top' | 'right' | 'bottom' | 'left'

export interface OmittedImpositionMark {
  side: 'front' | 'back'
  edge: ImpositionMarkEdge
  cutPosition: number
}

export interface ImpositionSideMarks {
  side: 'front' | 'back'
  marks: MarkSegment[]
  omittedMarks: OmittedImpositionMark[]
}

const unique = (values: number[]) => [...new Set(values.map(roundMillimeters))].sort((a, b) => a - b)

interface ImpositionMarkInput {
  result: ImpositionSideMarks
  edge: ImpositionMarkEdge
  cutPosition: number
  start: number
  available: number
  horizontal: boolean
  direction: -1 | 1
  dashed?: boolean | undefined
}

function addMark({ result, edge, cutPosition, start, available, horizontal, direction, dashed = false }: ImpositionMarkInput): void {
  const length = Math.min(MARK_LENGTH_MM, roundMillimeters(available))
  if (length < MIN_MARK_LENGTH_MM) {
    result.omittedMarks.push({ side: result.side, edge, cutPosition })
    return
  }
  const end = roundMillimeters(start + direction * length)
  const dash = dashed ? { dashed: true as const } : {}
  result.marks.push(
    horizontal
      ? { x1: Math.min(start, end), y1: cutPosition, x2: Math.max(start, end), y2: cutPosition, ...dash }
      : { x1: cutPosition, y1: Math.min(start, end), x2: cutPosition, y2: Math.max(start, end), ...dash },
  )
}

interface VerticalOuterMarkInput {
  side: ImpositionSideMarks
  cut: number
  top: number
  bottom: number
  paperHeight: number
  dashed?: boolean
}

function addVerticalOuterMarks({ side, cut, top, bottom, paperHeight, dashed }: VerticalOuterMarkInput): void {
  addMark({
    result: side,
    edge: 'top',
    cutPosition: cut,
    start: roundMillimeters(top - MARK_GAP_MM),
    available: top - MARK_GAP_MM,
    horizontal: false,
    direction: -1,
    dashed,
  })
  addMark({
    result: side,
    edge: 'bottom',
    cutPosition: cut,
    start: roundMillimeters(bottom + MARK_GAP_MM),
    available: paperHeight - bottom - MARK_GAP_MM,
    horizontal: false,
    direction: 1,
    dashed,
  })
}

interface HorizontalOuterMarkInput {
  side: ImpositionSideMarks
  cut: number
  left: number
  right: number
  paperWidth: number
}

function addHorizontalOuterMarks({ side, cut, left, right, paperWidth }: HorizontalOuterMarkInput): void {
  addMark({
    result: side,
    edge: 'left',
    cutPosition: cut,
    start: roundMillimeters(left - MARK_GAP_MM),
    available: left - MARK_GAP_MM,
    horizontal: true,
    direction: -1,
  })
  addMark({
    result: side,
    edge: 'right',
    cutPosition: cut,
    start: roundMillimeters(right + MARK_GAP_MM),
    available: paperWidth - right - MARK_GAP_MM,
    horizontal: true,
    direction: 1,
  })
}

function outerMarks(
  side: ImpositionSideMarks,
  placements: ImpositionPlacement[],
  paper: { width: number; height: number },
  foldCuts: Set<number>,
): void {
  const verticalCuts = unique(placements.flatMap(({ trim }) => [trim.x, trim.x + trim.width]))
  const horizontalCuts = unique(placements.flatMap(({ trim }) => [trim.y, trim.y + trim.height]))
  const bounds = unionBoxes(placements.map(({ bleedBox }) => bleedBox))
  const top = bounds.y
  const right = bounds.x + bounds.width
  const bottom = bounds.y + bounds.height
  const left = bounds.x
  for (const cut of verticalCuts) {
    if (foldCuts.has(cut)) continue
    addVerticalOuterMarks({ side, cut, top, bottom, paperHeight: paper.height })
  }
  for (const cut of horizontalCuts) addHorizontalOuterMarks({ side, cut, left, right, paperWidth: paper.width })
  for (const cut of foldCuts) addVerticalOuterMarks({ side, cut, top, bottom, paperHeight: paper.height, dashed: true })
}

function intersectsBleed(mark: MarkSegment, boxes: ImpositionPlacement['bleedBox'][]): boolean {
  return boxes.some(
    (box) =>
      Math.max(mark.x1, box.x) <= Math.min(mark.x2, box.x + box.width) && Math.max(mark.y1, box.y) <= Math.min(mark.y2, box.y + box.height),
  )
}

interface MarkRay {
  start: number
  cut: number
  horizontal: boolean
  direction: -1 | 1
  boxes: ImpositionPlacement['bleedBox'][]
}

function rayRoom({ start, cut, horizontal, direction, boxes }: MarkRay): number {
  const obstacles = boxes
    .filter((box) => {
      const acrossStart = horizontal ? box.y : box.x
      const acrossEnd = acrossStart + (horizontal ? box.height : box.width)
      if (cut < acrossStart || cut > acrossEnd) return false
      const alongStart = horizontal ? box.x : box.y
      const alongEnd = alongStart + (horizontal ? box.width : box.height)
      return direction < 0 ? alongEnd <= start : alongStart >= start
    })
    .map((box) => {
      const alongStart = horizontal ? box.x : box.y
      const alongEnd = alongStart + (horizontal ? box.width : box.height)
      return direction < 0 ? start - alongEnd - MARK_GAP_MM : alongStart - start - MARK_GAP_MM
    })
  return Math.max(0, Math.min(MARK_LENGTH_MM, ...obstacles))
}

function cornerMarks(side: ImpositionSideMarks, placements: ImpositionPlacement[], rows: number): void {
  const boxes = placements.map(({ bleedBox }) => bleedBox)
  const left = Math.min(...placements.map(({ trim }) => trim.x))
  const right = Math.max(...placements.map(({ trim }) => trim.x + trim.width))
  for (const placement of placements) {
    const { trim, bleedBox, row } = placement
    const candidates: [ImpositionMarkEdge, number, number, boolean, -1 | 1][] = []
    if (row > 0) {
      candidates.push(['top', trim.x, bleedBox.y - MARK_GAP_MM, false, -1])
      candidates.push(['top', trim.x + trim.width, bleedBox.y - MARK_GAP_MM, false, -1])
    }
    if (row < rows - 1) {
      candidates.push(['bottom', trim.x, bleedBox.y + bleedBox.height + MARK_GAP_MM, false, 1])
      candidates.push(['bottom', trim.x + trim.width, bleedBox.y + bleedBox.height + MARK_GAP_MM, false, 1])
    }
    if (trim.x > left) {
      candidates.push(['left', trim.y, bleedBox.x - MARK_GAP_MM, true, -1])
      candidates.push(['left', trim.y + trim.height, bleedBox.x - MARK_GAP_MM, true, -1])
    }
    if (trim.x + trim.width < right) {
      candidates.push(['right', trim.y, bleedBox.x + bleedBox.width + MARK_GAP_MM, true, 1])
      candidates.push(['right', trim.y + trim.height, bleedBox.x + bleedBox.width + MARK_GAP_MM, true, 1])
    }
    for (const [edge, cut, start, horizontal, direction] of candidates) {
      const before = side.marks.length
      addMark({
        result: side,
        edge,
        cutPosition: roundMillimeters(cut),
        start: roundMillimeters(start),
        available: rayRoom({ start, cut, horizontal, direction, boxes }),
        horizontal,
        direction,
      })
      const mark = side.marks.at(-1)
      if (side.marks.length > before && mark && intersectsBleed(mark, boxes)) {
        side.marks.pop()
        side.omittedMarks.push({ side: side.side, edge, cutPosition: roundMillimeters(cut) })
      }
    }
  }
}

function foldCutPositions(placements: ImpositionPlacement[]): Set<number> {
  const left = Math.min(...placements.map(({ trim }) => trim.x))
  const right = Math.max(...placements.map(({ trim }) => trim.x + trim.width))
  return new Set(unique(placements.flatMap(({ trim }) => [trim.x, trim.x + trim.width])).filter((cut) => cut !== left && cut !== right))
}

/** Computes physical crop-mark geometry without changing the fixed paper size. */
export function impositionMarks(
  imposition: Imposition,
  press: { bleed?: number | undefined; safe?: number | undefined } = {},
): ImpositionSideMarks[] {
  if (!imposition.marks) return []
  const { paper, placements: frontPlacements } = gridPlacements(imposition, press)
  const foldCuts = imposition.fold ? foldCutPositions(frontPlacements) : new Set<number>()
  const build = (sideName: 'front' | 'back', placements: ImpositionPlacement[]) => {
    const side: ImpositionSideMarks = { side: sideName, marks: [], omittedMarks: [] }
    outerMarks(side, placements, paper, foldCuts)
    if (imposition.cornerMarks) cornerMarks(side, placements, imposition.rows)
    return side
  }
  const front = build('front', frontPlacements)
  if (imposition.sides === 'one') return [front]
  const portrait = paper.width <= paper.height
  const axis = (imposition.flip === 'long') === portrait ? 'x' : 'y'
  const mirrorMark = (mark: MarkSegment): MarkSegment =>
    axis === 'x'
      ? { ...mark, x1: roundMillimeters(paper.width - mark.x1), x2: roundMillimeters(paper.width - mark.x2) }
      : { ...mark, y1: roundMillimeters(paper.height - mark.y1), y2: roundMillimeters(paper.height - mark.y2) }
  const mirrorEdge = (edge: ImpositionMarkEdge): ImpositionMarkEdge => {
    if (axis === 'x') return edge === 'left' ? 'right' : edge === 'right' ? 'left' : edge
    return edge === 'top' ? 'bottom' : edge === 'bottom' ? 'top' : edge
  }
  const back: ImpositionSideMarks = {
    side: 'back',
    marks: front.marks.map(mirrorMark),
    omittedMarks: front.omittedMarks.map(({ edge, cutPosition }) => ({
      side: 'back',
      edge: mirrorEdge(edge),
      cutPosition: roundMillimeters(
        axis === 'x' && (edge === 'top' || edge === 'bottom')
          ? paper.width - cutPosition
          : axis === 'y' && (edge === 'left' || edge === 'right')
            ? paper.height - cutPosition
            : cutPosition,
      ),
    })),
  }
  return [front, back]
}

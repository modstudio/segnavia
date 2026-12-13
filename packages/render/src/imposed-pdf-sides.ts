import {
  type ComposedPagePlacement,
  type Imposed,
  type Imposition,
  impose,
  imposeComposedPages,
  impositionBoxes,
  impositionMarks,
  type OmittedImpositionMark,
  type PiecePress,
} from '@segnavia/format'
import type { ImposedPdfSide } from './pdf-compose.ts'

export interface ResolvedImposedPdf {
  imposed: Imposed
  sides: ImposedPdfSide[]
  composed: ComposedPagePlacement[]
}

function imposedPages(imposition: Imposition, pageCounts: number | readonly number[], press: PiecePress) {
  if (typeof pageCounts === 'number') return { imposed: impose(imposition, pageCounts, press), composed: [] }
  const composed = imposeComposedPages(imposition, pageCounts, press)
  return {
    imposed: {
      paper: composed.paper,
      papers: composed.papers,
      sides: composed.sides,
      placements: composed.placements.map(({ placement }) => placement),
    },
    composed: composed.placements,
  }
}

export function resolveImposedPdf(
  imposition: Imposition,
  pageCounts: number | readonly number[],
  press: PiecePress,
  report?: (omittedMarks: OmittedImpositionMark[]) => void,
): ResolvedImposedPdf {
  const { imposed, composed } = imposedPages(imposition, pageCounts, press)
  const boxes = impositionBoxes(imposition, press)
  const marks = impositionMarks(imposition, press)
  report?.(marks.flatMap((side) => side.omittedMarks))
  const sides = boxes.map((sideBoxes) => {
    const sideMarks = marks.find((entry) => entry.side === sideBoxes.side)
    return { boxes: sideBoxes, ...(sideMarks ? { marks: sideMarks } : {}) }
  })
  return { imposed, sides, composed }
}

import { type ImpositionPlacement, impose, type PiecePress } from './imposition.ts'
import type { Imposition } from './imposition-schema.ts'

export interface ComposedPagePlacement {
  composedPage: number
  inputPage: number
  placement: ImpositionPlacement
  total: number
}

export interface ComposedPagesImposition {
  paper: { width: number; height: number }
  papers: number
  placements: ComposedPagePlacement[]
  sides: 1 | 2
}

export function imposeComposedPages(imposition: Imposition, counts: readonly number[], press: PiecePress = {}): ComposedPagesImposition {
  const pages = counts.flatMap((total, inputPage) =>
    Array.from({ length: total }, (_, composedPage) => ({ composedPage: composedPage + 1, inputPage, total })),
  )
  const imposed = impose(imposition, pages.length, press)
  const placements = imposed.placements.map((placement) => {
    const page = pages[placement.page]
    if (!page) throw new RangeError(`The placement names missing composed page ${String(placement.page)}.`)
    return { ...page, placement }
  })
  return { paper: imposed.paper, papers: imposed.papers, placements, sides: imposed.sides }
}

import { type Imposed, type Imposition, impose, type PiecePress } from '@segnavia/format'

export interface ComposedPagePlacement {
  composedPage: number
  inputPage: number
  placement: Imposed['placements'][number]
  total: number
}

interface ComposedPagesImposition {
  imposed: Imposed
  placements: ComposedPagePlacement[]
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
  return { imposed, placements }
}

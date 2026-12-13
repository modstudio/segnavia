import { expect, test } from 'bun:test'
import { impose } from './imposition.ts'
import { printedPagePlacementLayout } from './imposition-page-fit.ts'
import { Imposition } from './imposition-schema.ts'
import { Print } from './print.ts'

test('printed placement aligns its trim to corner and interior cell trims', () => {
  const print = Print.parse({ paper: { width: 120, height: 120, unit: 'mm' }, bleed: 3 })
  const imposition = Imposition.parse({
    paper: 'a3',
    columns: 2,
    rows: 2,
    cell: { width: 120, height: 120 },
    gap: { column: 5, row: 5 },
  })
  const papers = impose(imposition, 4, print).placements.map((placement) => printedPagePlacementLayout(print, placement).paper)
  expect(papers).toEqual([
    { x: -3, y: -3, width: 126, height: 126 },
    { x: 122, y: -3, width: 126, height: 126 },
    { x: -3, y: 122, width: 126, height: 126 },
    { x: 122, y: 122, width: 126, height: 126 },
  ])
})

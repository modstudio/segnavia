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
  const placements = impose(imposition, 4, print).placements
  expect(placements).toHaveLength(4)
  const corner = placements[0] as (typeof placements)[number]
  const interior = placements[3] as (typeof placements)[number]

  expect(printedPagePlacementLayout(print, corner).paper).toEqual({ x: -3, y: -3, width: 126, height: 126 })
  expect(printedPagePlacementLayout(print, interior).paper).toEqual({ x: 122, y: 122, width: 126, height: 126 })
})

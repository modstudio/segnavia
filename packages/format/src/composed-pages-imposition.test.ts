import { expect, test } from 'bun:test'
import { imposeComposedPages } from './composed-pages-imposition.ts'
import { Imposition } from './imposition-schema.ts'

test('sequence and repeat placements name their composed pages', () => {
  const grid = { paper: 'a3' as const, columns: 2, rows: 2, cell: { width: 120, height: 120 } }
  const sequence = imposeComposedPages(Imposition.parse(grid), [3, 2])
  expect(sequence.placements.map(({ composedPage, inputPage, placement }) => [placement.paper, inputPage, composedPage])).toEqual([
    [0, 0, 1],
    [0, 0, 2],
    [0, 0, 3],
    [0, 1, 1],
    [1, 1, 2],
  ])

  const repeat = imposeComposedPages(Imposition.parse({ ...grid, fill: 'repeat' }), [2])
  expect(repeat.placements.map(({ composedPage, placement }) => [placement.paper, composedPage])).toEqual([
    [0, 1],
    [0, 1],
    [0, 1],
    [0, 1],
    [1, 2],
    [1, 2],
    [1, 2],
    [1, 2],
  ])
})

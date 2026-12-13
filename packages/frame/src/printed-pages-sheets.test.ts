import { expect, test } from 'bun:test'
import { Imposition, impose, Page, Print, resolvePreflightProfile } from '@segnavia/format'
import { resolvePrintedPageHtml } from '@segnavia/html'
import { installFramePoolTestDocument } from './frame-pool.test-helper.ts'
import type { PreparedPrintedPages } from './printed-pages-load.ts'
import { type PrintedPagesLayout, printedPagesWindow } from './printed-pages-policy.ts'
import {
  buildPrintedPagesView,
  clearPendingPrintedFrames,
  type PrintedSheetLayout,
  type PrintedSheetState,
  printedPagesSheetLayout,
} from './printed-pages-sheets.ts'

const print = Print.parse({ paper: { width: 120, height: 120, unit: 'mm' }, bleed: 3 })
const grid = (fill: 'sequence' | 'repeat' = 'sequence') =>
  Imposition.parse({
    paper: 'a3',
    columns: 2,
    rows: 2,
    cell: { width: 120, height: 120 },
    gap: { column: 5, row: 5 },
    fill,
  })

function pagesInSlots(layout: PrintedSheetLayout, slots: readonly number[]): number[] {
  return layout.slots.filter(({ slot }) => slots.includes(slot)).flatMap(({ cells }) => cells.map(({ page }) => page))
}

test('sheet cells carry the imposed placement and printed-page frame geometry', () => {
  const imposition = grid('repeat')
  const expected = impose(imposition, 1, print)
  const layout = printedPagesSheetLayout(imposition, 1, print, print)

  expect(layout.sheetCount).toBe(1)
  expect(layout.slots).toHaveLength(1)
  expect(layout.slots[0]?.cells.map(({ placement }) => placement)).toEqual(expected.placements)
  expect(layout.slots[0]?.cells.map(({ frame }) => frame)).toEqual([
    { x: -3, y: -3, width: 126, height: 126 },
    { x: 122, y: -3, width: 126, height: 126 },
    { x: -3, y: 122, width: 126, height: 126 },
    { x: 122, y: 122, width: 126, height: 126 },
  ])
})

test('a 200-page 2-by-2 layout has 50 sheets', () => {
  const layout = printedPagesSheetLayout(grid(), 200, print, print)

  expect(layout.sheetCount).toBe(50)
})

test('the sheet window composes only cells in its visible band and margin', () => {
  const layout = printedPagesSheetLayout(grid(), 200, print, print)
  const extents = layout.slots.map(({ slot }) => ({ page: slot, start: (slot - 1) * 100, end: slot * 100 - 10 }))
  const window = printedPagesWindow(extents, 2000, 90, 100, 300)

  expect(window.compose).toEqual([21, 20, 22])
  expect(pagesInSlots(layout, window.compose)).toEqual([77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88])
})

test('right-to-left imposition places the first cell at the physical right', () => {
  const imposition = Imposition.parse({
    paper: 'a3',
    columns: 2,
    rows: 1,
    cell: { width: 120, height: 120 },
    dir: 'rtl',
  })
  const cells = printedPagesSheetLayout(imposition, 2, print, print).slots[0]?.cells

  expect(cells?.map(({ page, placement }) => ({ page, x: placement.trim.x }))).toEqual([
    { page: 1, x: 177 },
    { page: 2, x: 57 },
  ])
})

test('a changed printed bleed rebuilds an otherwise unchanged imposed view', () => {
  const restoreDocument = installFramePoolTestDocument()
  try {
    const host = document.createElement('div')
    const page = resolvePrintedPageHtml(
      Page.parse({
        print,
        printedPages: { parents: [{ name: 'body' }], parentRules: [{ parent: 'body' }], sections: [{ id: 'body', html: '<p>Body</p>' }] },
      }),
    )
    const prepared = (bleed: number): PreparedPrintedPages => ({
      page: { ...page, imposition: grid(), print: Print.parse({ paper: print.paper, bleed }) },
      count: 4,
      fontCss: '',
      fontFailures: [],
      layouts: [],
      preflightSeed: [],
    })
    const layout: PrintedPagesLayout = 'single'
    const common = { generation: 1, layout, compose: { css: '', origins: [], profile: resolvePreflightProfile(undefined) } }
    const first = buildPrintedPagesView(host, prepared(3), {
      ...common,
      currentGeometry: undefined,
      current: { papers: new Map(), sheets: undefined },
    })
    const second = buildPrintedPagesView(host, prepared(4), {
      ...common,
      currentGeometry: first.geometry,
      current: { papers: first.papers, sheets: first.sheets },
    })

    expect(second.geometry).not.toBe(first.geometry)
    expect(second.papers).not.toBe(first.papers)
    expect(second.sheets?.get(1)?.slot.dataset['slot']).toBe('1')
    expect(second.sheets?.get(1)?.slot.dataset['page']).toBeUndefined()
  } finally {
    restoreDocument()
  }
})

test('pending imposed cell frames are cleared through their sheet states', () => {
  const restoreDocument = installFramePoolTestDocument()
  const slot = document.createElement('div')
  const pending = document.createElement('iframe')
  slot.append(pending)
  const cell = { page: 1, slot, pending, pendingDocument: 'old' }
  const sheet: PrintedSheetState = { page: 1, sheet: 1, side: 'front', slot: document.createElement('div'), cells: [cell] }

  clearPendingPrintedFrames([sheet], [sheet])

  expect(slot.querySelector('iframe')).toBeNull()
  expect(cell.pending).toBeUndefined()
  expect(cell.pendingDocument).toBeUndefined()
  restoreDocument()
})

import { describe, expect, test } from 'bun:test'
import type { Board } from './board.ts'
import {
  deriveSectionCells,
  type GridInsertion,
  gridDropMarkerBox,
  gridDropTarget,
  insertIntoGrid,
  layoutSection,
  removeFromGrid,
} from './board-section-grid.ts'
import { alignTallGridItem, insertLooseAtGridTarget } from './board-section-grid-test-helper.ts'
import { SECTION_GAP, SECTION_PADDING, SECTION_TITLE_ROOM } from './board-sections.ts'
import { expectDefined } from './expect-defined.test-helper.ts'

const shapes = {
  items: {
    wide: { width: 200, height: 100 },
    tall: { width: 100, height: 300 },
    small: { width: 100, height: 100 },
    extra: { width: 100, height: 100 },
    loose: { width: 100, height: 100 },
  },
  labels: {},
}

function insert(board: Board, ids: readonly string[], target: GridInsertion['target']): Board {
  return insertIntoGrid(board, shapes, { section: 'grid', ids, target })
}

function fixture(direction: Board['direction'] = 'ltr'): Board {
  return {
    title: 'Grid',
    direction,
    items: [
      { id: 'wide', kind: 'deck', address: 'wide', x: 30, y: 40, width: 200 },
      { id: 'tall', kind: 'page', address: 'tall', x: 260, y: 50, width: 100 },
      { id: 'small', kind: 'deck', address: 'small', x: 30, y: 380, width: 100 },
      { id: 'extra', kind: 'deck', address: 'extra', x: 500, y: 500, width: 100 },
      { id: 'loose', kind: 'deck', address: 'loose', x: 600, y: 500, width: 100 },
    ],
    labels: [],
    sections: [
      {
        id: 'grid',
        title: 'Grid',
        rectangle: { x: 0, y: 0, width: 10, height: 10 },
        items: ['wide', 'tall', 'small'],
        cells: [
          { id: 'wide', row: 0, column: 0 },
          { id: 'tall', row: 0, column: 1 },
          { id: 'small', row: 1, column: 0 },
        ],
      },
    ],
  }
}

describe('auto section grid geometry', () => {
  test('uses the widest column item and tallest row item', () => {
    const laidOut = layoutSection(fixture(), shapes, 'grid')
    expect(laidOut.items.slice(0, 3).map(({ x, y }) => ({ x, y }))).toEqual([
      { x: SECTION_PADDING, y: SECTION_PADDING + SECTION_TITLE_ROOM },
      { x: SECTION_PADDING + 200 + SECTION_GAP, y: SECTION_PADDING + SECTION_TITLE_ROOM },
      { x: SECTION_PADDING, y: SECTION_PADDING + SECTION_TITLE_ROOM + 300 + SECTION_GAP },
    ])
    expect(laidOut.sections[0]?.rectangle).toMatchObject({
      width: 200 + SECTION_GAP + 100 + SECTION_PADDING * 2,
      height: 300 + SECTION_GAP + 100 + SECTION_PADDING * 2 + SECTION_TITLE_ROOM,
    })
  })

  test('derives cells from overlapping vertical bounds and mirrors reading order', () => {
    const value = fixture()
    const section = value.sections[0]
    expectDefined(section)
    const withoutCells = { ...value, sections: [{ ...section, cells: undefined }] }
    expect(deriveSectionCells(withoutCells, shapes, 'grid')).toEqual([
      { id: 'wide', row: 0, column: 0 },
      { id: 'tall', row: 0, column: 1 },
      { id: 'small', row: 1, column: 0 },
    ])
    const aligned = {
      ...withoutCells,
      direction: 'rtl' as const,
      items: withoutCells.items.map(alignTallGridItem),
    }
    expect(deriveSectionCells(aligned, shapes, 'grid').map((cell) => cell.id)).toEqual(['tall', 'wide', 'small'])
  })

  test('lays out right-to-left columns from the right', () => {
    const laidOut = layoutSection(fixture('rtl'), shapes, 'grid')
    expect(laidOut.items.find((item) => item.id === 'wide')?.x).toBe(SECTION_PADDING + 100 + SECTION_GAP)
    expect(laidOut.items.find((item) => item.id === 'tall')?.x).toBe(SECTION_PADDING)
  })

  test('does not restore a stale cell after membership changes', () => {
    const value = fixture()
    const section = value.sections[0]
    expectDefined(section)
    const withoutTall = { ...value, sections: [{ ...section, items: section.items.filter((id) => id !== 'tall') }] }
    const laidOut = layoutSection(withoutTall, shapes, 'grid')
    expect(laidOut.sections[0]?.items).toEqual(['wide', 'small'])
    expect(laidOut.sections[0]?.cells?.some((cell) => cell.id === 'tall')).toBe(false)
    expect(laidOut.items.find((item) => item.id === 'tall')).toMatchObject({ x: 260, y: 50 })
  })

  test('maps a physical right-edge drop to before in right-to-left reading order', () => {
    const laidOut = layoutSection(fixture('rtl'), shapes, 'grid')
    const wide = laidOut.items.find((item) => item.id === 'wide')
    expectDefined(wide)
    expect(gridDropTarget(laidOut, shapes, 'grid', { x: wide.x + wide.width - 1, y: wide.y + 50 })).toEqual({
      anchor: 'wide',
      side: 'before',
      axis: 'row',
    })
  })

  test('inserts on all four item edges and in track gaps', () => {
    const laidOut = layoutSection(fixture(), shapes, 'grid')
    const item = laidOut.items[0]
    expectDefined(item)
    expect(gridDropTarget(laidOut, shapes, 'grid', { x: item.x + 1, y: item.y + 50 })).toEqual({
      anchor: 'wide',
      side: 'before',
      axis: 'row',
    })
    expect(gridDropTarget(laidOut, shapes, 'grid', { x: item.x + item.width - 1, y: item.y + 50 })).toEqual({
      anchor: 'wide',
      side: 'after',
      axis: 'row',
    })
    expect(gridDropTarget(laidOut, shapes, 'grid', { x: item.x + 100, y: item.y + 1 })).toEqual({
      anchor: 'wide',
      side: 'before',
      axis: 'column',
    })
    expect(gridDropTarget(laidOut, shapes, 'grid', { x: item.x + 100, y: item.y + 99 })).toEqual({
      anchor: 'wide',
      side: 'after',
      axis: 'column',
    })
    expect(gridDropTarget(laidOut, shapes, 'grid', { x: item.x + item.width + SECTION_GAP / 2, y: item.y + 50 })).toEqual({
      anchor: 'tall',
      side: 'before',
      axis: 'row',
    })
  })

  test('uses grid track geometry for row and column markers', () => {
    const laidOut = layoutSection(fixture(), shapes, 'grid')
    expect(gridDropMarkerBox(laidOut, shapes, 'grid', { anchor: 'tall', side: 'before', axis: 'row' })).toEqual({
      x: SECTION_PADDING + 200 + SECTION_GAP,
      y: SECTION_PADDING + SECTION_TITLE_ROOM,
      width: 2,
      height: 300,
    })
    expect(gridDropMarkerBox(laidOut, shapes, 'grid', { anchor: 'small', side: 'before', axis: 'column' })).toEqual({
      x: SECTION_PADDING,
      y: SECTION_PADDING + SECTION_TITLE_ROOM + 300 + SECTION_GAP,
      width: 200,
      height: 2,
    })
    expect(gridDropMarkerBox(laidOut, shapes, 'grid', { row: 1, column: 1, axis: 'cell' })).toEqual({
      x: SECTION_PADDING + 200 + SECTION_GAP,
      y: SECTION_PADDING + SECTION_TITLE_ROOM + 300 + SECTION_GAP,
      width: 100,
      height: 100,
    })
  })

  test('mirrors row marker edges with right-to-left columns', () => {
    const laidOut = layoutSection(fixture('rtl'), shapes, 'grid')
    expect(gridDropMarkerBox(laidOut, shapes, 'grid', { anchor: 'tall', side: 'before', axis: 'row' })?.x).toBe(SECTION_PADDING + 100)
  })
})


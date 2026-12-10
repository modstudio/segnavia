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


describe('auto section grid edits', () => {
  test('inserts several ids together and shifts only the target row', () => {
    const inserted = insert(fixture(), ['extra', 'small'], { anchor: 'tall', side: 'before', axis: 'row' })
    expect(inserted.sections[0]?.cells).toEqual([
      { id: 'wide', row: 0, column: 0 },
      { id: 'extra', row: 0, column: 1 },
      { id: 'small', row: 0, column: 2 },
      { id: 'tall', row: 0, column: 3 },
    ])
  })

  test('column insertion leaves cells in other rows alone', () => {
    const inserted = insert(fixture(), ['extra'], { row: 1, column: 1, axis: 'cell' })
    expect(inserted.sections[0]?.cells).toContainEqual({ id: 'wide', row: 0, column: 0 })
    expect(inserted.sections[0]?.cells).toContainEqual({ id: 'tall', row: 0, column: 1 })
    expect(inserted.sections[0]?.cells).toContainEqual({ id: 'small', row: 1, column: 0 })
    expect(inserted.sections[0]?.cells).toContainEqual({ id: 'extra', row: 1, column: 1 })
  })

  test('fills a vacant cell without shifting a later cell in that row', () => {
    const withHole = insert(fixture(), ['extra'], { row: 2, column: 1, axis: 'cell' })
    const laidOut = layoutSection(withHole, shapes, 'grid')
    const extra = laidOut.items.find((item) => item.id === 'extra')
    expectDefined(extra)
    const target = gridDropTarget(laidOut, shapes, 'grid', { x: SECTION_PADDING + 50, y: extra.y + 50 })
    expect(target).toEqual({ row: 2, column: 0, axis: 'cell' })
    const filled = insertLooseAtGridTarget(laidOut, shapes, target)
    expect(filled.sections[0]?.cells).toContainEqual({ id: 'loose', row: 2, column: 0 })
    expect(filled.sections[0]?.cells).toContainEqual({ id: 'extra', row: 2, column: 1 })
  })

  test('closes a row gap and renumbers after a column empties', () => {
    const rowClosed = removeFromGrid(fixture(), shapes, ['wide'])
    expect(rowClosed.sections[0]?.cells).toContainEqual({ id: 'tall', row: 0, column: 0 })
    const columnClosed = removeFromGrid(fixture(), shapes, ['tall'])
    expect(columnClosed.sections[0]?.cells).toEqual([
      { id: 'wide', row: 0, column: 0 },
      { id: 'small', row: 1, column: 0 },
    ])
  })

  test('removes an empty column from a grid containing vacant cells', () => {
    const withHole = insert(fixture(), ['extra'], { row: 2, column: 1, axis: 'cell' })
    const withoutSecondColumn = removeFromGrid(withHole, shapes, ['tall', 'extra'])
    expect(withoutSecondColumn.sections[0]?.cells).toEqual([
      { id: 'wide', row: 0, column: 0 },
      { id: 'small', row: 1, column: 0 },
    ])
  })

  test('leaves a manual section untouched by layout', () => {
    const value = fixture()
    const section = value.sections[0]
    expectDefined(section)
    value.sections[0] = { ...section, layout: 'manual' }
    expect(layoutSection(value, shapes, 'grid')).toBe(value)
  })

  function singleRow() {
    const value = fixture()
    const section = value.sections[0]
    expectDefined(section)
    return {
      ...value,
      sections: [{ ...section, items: ['wide', 'tall', 'small'], cells: section.items.map((id, column) => ({ id, row: 0, column })) }],
    }
  }

  test('reorders forwards within a row from an item anchor', () => {
    const reordered = insert(singleRow(), ['wide'], { anchor: 'small', side: 'before', axis: 'row' })
    expect(reordered.sections[0]?.items).toEqual(['tall', 'wide', 'small'])
  })

  test('reorders backwards within a row from an item anchor', () => {
    const reordered = insert(singleRow(), ['small'], { anchor: 'tall', side: 'before', axis: 'row' })
    expect(reordered.sections[0]?.items).toEqual(['wide', 'small', 'tall'])
  })

  test('a drop on a member own edge preserves row order', () => {
    const reordered = insert(singleRow(), ['wide'], { anchor: 'wide', side: 'after', axis: 'row' })
    expect(reordered.sections[0]?.items).toEqual(['wide', 'tall', 'small'])
    expect(insert(singleRow(), ['wide'], { anchor: 'wide', side: 'before', axis: 'column' }).sections[0]?.cells).toEqual([
      { id: 'wide', row: 0, column: 0 },
      { id: 'tall', row: 0, column: 1 },
      { id: 'small', row: 0, column: 2 },
    ])
  })

  test('reorders within a column from an item anchor', () => {
    const value = fixture()
    const section = value.sections[0]
    expectDefined(section)
    const column = {
      ...value,
      sections: [{ ...section, items: ['wide', 'tall', 'small'], cells: section.items.map((id, row) => ({ id, row, column: 0 })) }],
    }
    const reordered = insert(column, ['wide'], { anchor: 'small', side: 'before', axis: 'column' })
    expect(reordered.sections[0]?.items).toEqual(['tall', 'wide', 'small'])
  })

  test('places a row member directly below its anchor after removal', () => {
    const value = singleRow()
    const section = value.sections[0]
    expectDefined(section)
    const pair = { ...value, sections: [{ ...section, items: ['wide', 'tall'], cells: section.cells.slice(0, 2) }] }
    expect(insert(pair, ['wide'], { anchor: 'tall', side: 'after', axis: 'column' }).sections[0]?.cells).toEqual([
      { id: 'tall', row: 0, column: 0 },
      { id: 'wide', row: 1, column: 0 },
    ])
  })

  test('places a corner member below an anchor in its original column', () => {
    const value = fixture()
    const section = value.sections[0]
    expectDefined(section)
    const grid = {
      ...value,
      sections: [
        {
          ...section,
          items: ['wide', 'tall', 'small', 'extra'],
          cells: [
            { id: 'wide', row: 0, column: 0 },
            { id: 'tall', row: 0, column: 1 },
            { id: 'small', row: 1, column: 0 },
            { id: 'extra', row: 1, column: 1 },
          ],
        },
      ],
    }
    expect(insert(grid, ['wide'], { anchor: 'small', side: 'after', axis: 'column' }).sections[0]?.cells).toEqual([
      { id: 'tall', row: 0, column: 0 },
      { id: 'small', row: 1, column: 0 },
      { id: 'extra', row: 1, column: 1 },
      { id: 'wide', row: 2, column: 0 },
    ])
  })

  test('places a lone-row member after an anchor in the remaining row', () => {
    const value = fixture()
    const section = value.sections[0]
    expectDefined(section)
    const grid = {
      ...value,
      sections: [
        {
          ...section,
          items: ['wide', 'small', 'extra'],
          cells: [
            { id: 'wide', row: 0, column: 0 },
            { id: 'small', row: 1, column: 0 },
            { id: 'extra', row: 1, column: 1 },
          ],
        },
      ],
    }
    expect(insert(grid, ['wide'], { anchor: 'extra', side: 'after', axis: 'row' }).sections[0]?.cells).toEqual([
      { id: 'small', row: 0, column: 0 },
      { id: 'extra', row: 0, column: 1 },
      { id: 'wide', row: 0, column: 2 },
    ])
  })

  test('derives two rows before removing from a section without stored cells', () => {
    const value = fixture()
    const section = value.sections[0]
    expectDefined(section)
    const withoutCells = { ...value, sections: [{ ...section, cells: undefined }] }
    expect(removeFromGrid(withoutCells, shapes, ['wide']).sections[0]?.cells).toEqual([
      { id: 'tall', row: 0, column: 0 },
      { id: 'small', row: 1, column: 0 },
    ])
  })
})

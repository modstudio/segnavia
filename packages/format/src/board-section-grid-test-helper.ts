import type { Board } from './board.ts'
import { type GridInsertion, insertIntoGrid } from './board-section-grid.ts'
import type { ComputedBoardShapes } from './board-shapes.ts'

export const alignTallGridItem = (item: Board['items'][number]): Board['items'][number] =>
  item.id === 'tall' ? { ...item, y: 40 } : item

export function insertLooseAtGridTarget(
  board: Board,
  shapes: ComputedBoardShapes,
  target: GridInsertion['target'] | undefined,
): Board {
  return target === undefined ? board : insertIntoGrid(board, shapes, { section: 'grid', ids: ['loose'], target })
}

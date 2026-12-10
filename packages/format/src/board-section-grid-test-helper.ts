import type { Board } from './board.ts'
import { type GridInsertion, insertIntoGrid } from './board-section-grid.ts'

export const alignTallGridItem = (item: Board['items'][number]): Board['items'][number] => (item.id === 'tall' ? { ...item, y: 40 } : item)

export function insertLooseAtGridTarget(
  board: Board,
  shapes: Parameters<typeof insertIntoGrid>[1],
  target: GridInsertion['target'] | undefined,
): Board {
  return target === undefined ? board : insertIntoGrid(board, shapes, { section: 'grid', ids: ['loose'], target })
}

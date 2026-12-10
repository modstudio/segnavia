import type { Board, BoardItem } from './board.ts'
import type { editBoard } from './edit-board.ts'

type EditResult = ReturnType<typeof editBoard>
export type SuccessfulEdit = Extract<EditResult, { ok: true }>

export function hasEditAdjustment(result: SuccessfulEdit, kind: SuccessfulEdit['adjustments'][number]['kind'], id: string): boolean {
  return result.adjustments.some((adjustment) => adjustment.kind === kind && adjustment.id === id)
}

export const onLogicalStart = (item: BoardItem, reference: BoardItem, direction: Board['direction']): boolean =>
  direction === 'ltr' ? item.x + item.width < reference.x : item.x > reference.x + reference.width

export const onLogicalEnd = (item: BoardItem, reference: BoardItem, direction: Board['direction']): boolean =>
  direction === 'ltr' ? item.x > reference.x + reference.width : item.x + item.width < reference.x

export const inReadingOrder = (first: BoardItem | undefined, second: BoardItem | undefined, direction: Board['direction']): boolean =>
  (second?.x ?? 0) > (first?.x ?? 0) === (direction === 'ltr')

export const defaultResizeX = (direction: Board['direction']): number => (direction === 'ltr' ? 0 : -20)
export const endResizeX = (direction: Board['direction']): number => (direction === 'ltr' ? -20 : 0)
export const moveThirdItem = (item: BoardItem): BoardItem => (item.id === 'c' ? { ...item, x: 332 } : item)

export const clearsObstacle = (moved: BoardItem | undefined, obstacle: BoardItem | undefined): boolean =>
  (moved?.x ?? 0) >= (obstacle?.x ?? 0) + (obstacle?.width ?? 0)

export const editRefusal = (result: EditResult): string => (result.ok ? '' : result.refusal)
export const isAtomicThirdRefusal = (result: EditResult): boolean =>
  !result.ok && /^board command 2 .*Nothing was changed\.$/.test(result.refusal)
export const directionForIndex = (index: number): Board['direction'] => (index % 2 === 1 ? 'rtl' : 'ltr')

import type { Board } from './board.ts'
import { type BoardShapes, itemRectangle, labelRectangle } from './board-geometry.ts'
import type { Box } from './deck.ts'
import type { Document } from './document.ts'
import type { DocumentBatch } from './document-op.ts'

export type BoardChangedKind = 'item' | 'section' | 'label'
export interface BoardChangedEntity {
  kind: BoardChangedKind
  id: string
  box?: Box
}

export interface BoardEditAdjustment {
  command: number
  kind: BoardEditAdjustmentKind
  id: string
  detail: string
  box?: Box
}

export type BoardEditAdjustmentKind =
  | 'auto-layout'
  | 'default-anchor'
  | 'default-columns'
  | 'default-gap'
  | 'default-layout'
  | 'default-target'
  | 'default-width'
  | 'estimated-shape'
  | 'generated-id'
  | 'measured-label'
  | 'membership-moved'
  | 'nudge'
  | 'provisional-shape'
  | 'settle'
  | 'width-clamped'

export interface BoardEditSuccess {
  ok: true
  board: Board
  document: Document
  batch: DocumentBatch
  changed: BoardChangedEntity[]
  adjustments: BoardEditAdjustment[]
  detail: 'concise' | 'full'
}

export interface BoardEditFailure {
  ok: false
  refusal: string
}

export type BoardEditResult = BoardEditSuccess | BoardEditFailure

function boxes(board: Board, shapes: BoardShapes): Map<string, { kind: BoardChangedKind; box: Box }> {
  const result = new Map<string, { kind: BoardChangedKind; box: Box }>()
  for (const item of board.items) {
    const shape = shapes.items[item.id]
    if (shape) result.set(item.id, { kind: 'item', box: itemRectangle(item, shapes) })
  }
  for (const section of board.sections) result.set(section.id, { kind: 'section', box: section.rectangle })
  for (const label of board.labels) {
    const shape = shapes.labels[label.id]
    if (shape) result.set(label.id, { kind: 'label', box: labelRectangle(label, shapes) })
  }
  return result
}

function sameBox(left: Box | undefined, right: Box | undefined): boolean {
  return !!left && !!right && left.x === right.x && left.y === right.y && left.width === right.width && left.height === right.height
}

interface ChangedEntitiesInput {
  before: Board
  after: Board
  shapes: BoardShapes
  detail: 'concise' | 'full'
  previousShapes?: BoardShapes
}

export function changedEntities({ before, after, shapes, detail, previousShapes = shapes }: ChangedEntitiesInput): BoardChangedEntity[] {
  const previous = boxes(before, previousShapes)
  return [...boxes(after, shapes)].flatMap(([id, current]) => {
    if (sameBox(previous.get(id)?.box, current.box)) return []
    return [{ kind: current.kind, id, ...(detail === 'full' ? { box: current.box } : {}) }]
  })
}

interface BoardEntityAt {
  kind: BoardChangedKind
  box: Box
}

export function entityAt(board: Board, shapes: BoardShapes, id: string): BoardEntityAt | undefined
export function entityAt(board: Board, shapes: BoardShapes): (id: string) => BoardEntityAt | undefined
export function entityAt(
  board: Board,
  shapes: BoardShapes,
  id?: string,
): BoardEntityAt | undefined | ((id: string) => BoardEntityAt | undefined) {
  const entities = boxes(board, shapes)
  return id === undefined ? (candidate) => entities.get(candidate) : entities.get(id)
}

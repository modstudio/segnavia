import type { Board } from './board.ts'
import type { BoardCommandOptions } from './board-command-core.ts'
import type { BoardCommand } from './board-commands.ts'
import type { ComputedBoardShapes } from './board-shapes.ts'
import { isRecord } from './closed-object.ts'
import { Document, type Document as DocumentValue } from './document.ts'
import { editBoard } from './edit-board.ts'
import { expectDefined } from './expect-defined.test-helper.ts'

export function boardItemById(board: Board, id: string): Board['items'][number] {
  const item = board.items.find((candidate) => candidate.id === id)
  expectDefined(item)
  return item
}

export function documentForBoard(board: Board): DocumentValue {
  return Document.parse({
    type: 'document',
    id: 'test-board',
    kind: 'board',
    title: board.title,
    settings: { dir: board.direction },
    children: [
      ...board.items.map((item) => ({ type: 'item' as const, ...item })),
      ...board.labels.map((label) => ({ type: 'label' as const, ...label })),
      ...board.sections.map((section) => ({ type: 'boardSection' as const, ...section })),
    ],
  })
}

export function editBoardForBoard(
  board: Board,
  commands: BoardCommand[],
  shapes: ComputedBoardShapes,
  options?: BoardCommandOptions,
): ReturnType<typeof editBoard> {
  return editBoard(documentForBoard(board), commands, shapes, options)
}

export function refusedBoardEditForBoard(
  board: Board,
  commands: unknown[],
  shapes: ComputedBoardShapes,
  options?: BoardCommandOptions,
): { ok: false; refusal: string } {
  const result: unknown = Reflect.apply(editBoardForBoard, undefined, [board, commands, shapes, options])
  if (!isRecord(result) || result['ok'] !== false || typeof result['refusal'] !== 'string')
    throw new Error('the invalid board command fixture unexpectedly succeeded')
  return { ok: false, refusal: result['refusal'] }
}

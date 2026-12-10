import type { Board } from './board.ts'
import type { BoardCommandOptions } from './board-command-core.ts'
import { BOARD_COMMAND_HANDLERS } from './board-command-handlers.ts'
import { BoardCommandRefusal } from './board-command-resolvers.ts'
import { BoardCommand } from './board-commands.ts'
import { type BoardEditAdjustment, type BoardEditResult, changedEntities, entityAt } from './board-edit-result.ts'
import type { ComputedBoardShapes } from './board-shapes.ts'
import { isRecord } from './closed-object.ts'
import type { Document } from './document.ts'
import { diffDocuments } from './document-diff.ts'
import { fingerprintDocument } from './document-fingerprint.ts'
import { boardFromDocument, documentFromBoard } from './document-lowering.ts'

function commandType(value: unknown): string {
  if (!isRecord(value) || typeof value['type'] !== 'string') return 'unknown'
  return value['type']
}

function refusal(index: number, type: string, problem: string, clearing: string): BoardEditResult {
  return { ok: false, refusal: `board command ${String(index)} (${type}) refused: ${problem}; ${clearing}. Nothing was changed.` }
}

function fullAdjustments(board: Board, shapes: ComputedBoardShapes['shapes'], adjustments: BoardEditAdjustment[]): BoardEditAdjustment[] {
  const findEntity = entityAt(board, shapes)
  return adjustments.map((adjustment) => {
    const entity = findEntity(adjustment.id)
    return entity ? { ...adjustment, box: entity.box } : adjustment
  })
}

interface AppliedCommands {
  current: Board
  currentShapes: ComputedBoardShapes['shapes']
  adjustments: BoardEditAdjustment[]
}

function applyCommands(
  board: Board,
  commands: BoardCommand[],
  shapes: ComputedBoardShapes,
  options: BoardCommandOptions,
): AppliedCommands | BoardEditResult {
  let current = board
  let currentShapes = shapes.shapes
  const adjustments: BoardEditAdjustment[] = []
  for (let index = 0; index < commands.length; index += 1) {
    const input: unknown = commands[index]
    const parsed = BoardCommand.safeParse(input)
    if (!parsed.success)
      return refusal(
        index,
        commandType(input),
        parsed.error.issues[0]?.message ?? 'the command is invalid',
        'pass a command matching BoardCommand',
      )
    try {
      const result = BOARD_COMMAND_HANDLERS[parsed.data.type](
        {
          board: current,
          shapes: currentShapes,
          provisional: new Set(shapes.provisional),
          estimated: new Set(shapes.estimated),
          options,
          command: index,
        },
        parsed.data,
      )
      current = result.board
      currentShapes = result.shapes
      adjustments.push(...result.adjustments)
    } catch (error) {
      if (error instanceof BoardCommandRefusal) return refusal(index, parsed.data.type, error.message, error.clearing)
      const message = error instanceof Error ? error.message : String(error)
      return refusal(index, parsed.data.type, message, 'correct the command or the board so the step can be established')
    }
  }
  return { current, currentShapes, adjustments }
}

function uniqueAdjustments(adjustments: BoardEditAdjustment[]): BoardEditAdjustment[] {
  return adjustments.filter(
    (adjustment, index, values) =>
      values.findIndex((entry) => entry.command === adjustment.command && entry.kind === adjustment.kind && entry.id === adjustment.id) ===
      index,
  )
}

export function editBoard(
  document: Document,
  commands: BoardCommand[],
  shapes: ComputedBoardShapes,
  options: BoardCommandOptions = {},
): BoardEditResult {
  const board = boardFromDocument(document)
  const applied = applyCommands(board, commands, shapes, options)
  if ('ok' in applied) return applied
  const { current, currentShapes } = applied
  const detail = options.detail ?? 'concise'
  const adjustments = uniqueAdjustments(applied.adjustments)
  const editedDocument = documentFromBoard(current, document)
  return {
    ok: true,
    board: current,
    document: editedDocument,
    batch: { base: fingerprintDocument(document), ops: diffDocuments(document, editedDocument) },
    changed: changedEntities({ before: board, after: current, shapes: currentShapes, detail, previousShapes: shapes.shapes }),
    adjustments: detail === 'full' ? fullAdjustments(current, currentShapes, adjustments) : adjustments,
    detail,
  }
}

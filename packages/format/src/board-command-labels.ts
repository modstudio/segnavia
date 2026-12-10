import { type Board, type BoardLabel, LABEL_MIN_WIDTH } from './board.ts'
import {
  type BoardCommandHandler,
  type CommandContext,
  type CommandResult,
  newEntityId,
  placementAdjustments,
  placementEstimatedLabels,
  settled,
} from './board-command-core.ts'
import { BoardCommandRefusal, resolveLabel } from './board-command-resolvers.ts'
import { placeBoardEntityTarget } from './board-command-targets.ts'
import type { BoardCommand, BoardCommandOf } from './board-commands.ts'
import { withLabelWidth } from './board-edit.ts'
import type { BoardEditAdjustment } from './board-edit-result.ts'
import { labelShape } from './board-shapes.ts'
import type { MeasuredSize } from './geometry.ts'

function sizedLabel(
  context: CommandContext,
  label: BoardLabel,
): { label: BoardLabel; shape: MeasuredSize; adjustment: BoardEditAdjustment } {
  const result = labelShape(label, context.options.measureLabel)
  if (result.source === 'measured') {
    if (!(result.shape.width > 0 && result.shape.height > 0))
      throw new BoardCommandRefusal(
        `label "${label.id}" measured ${String(result.shape.width)}x${String(result.shape.height)}`,
        'return a positive width and height from measureLabel',
      )
    return {
      label: { ...label, size: result.shape },
      shape: result.shape,
      adjustment: { command: context.command, kind: 'measured-label', id: label.id, detail: `Measured label "${label.id}" from its text.` },
    }
  }
  return {
    label,
    shape: result.shape,
    adjustment: {
      command: context.command,
      kind: 'estimated-shape',
      id: label.id,
      detail: `Used an estimated shape for label "${label.id}".`,
    },
  }
}

function labelAdd(context: CommandContext, command: BoardCommandOf<'label-add'>): CommandResult {
  const identity = newEntityId(context, command.id, 'label')
  const sized = sizedLabel(context, { id: identity.id, text: command.text, x: 0, y: 0 })
  const shapes = { ...context.shapes, labels: { ...context.shapes.labels, [identity.id]: sized.shape } }
  let intended: Board = { ...context.board, labels: [...context.board.labels, sized.label] }
  const target = command.target ?? { free: true as const }
  const placement = placeBoardEntityTarget(intended, shapes, { kind: 'label', id: identity.id }, target)
  intended = placement.board
  const adjustments: BoardEditAdjustment[] = [sized.adjustment, ...placementAdjustments(context, placement)]
  if (identity.adjustment) adjustments.push(identity.adjustment)
  if (!command.target)
    adjustments.push({
      command: context.command,
      kind: 'default-target',
      id: identity.id,
      detail: 'Placed the label at the first free spot.',
    })
  return settled(context, intended, shapes, {
    touched: [identity.id],
    adjustments,
    usedEstimatedLabels: placementEstimatedLabels(placement),
  })
}

function labelRemove(context: CommandContext, command: BoardCommandOf<'label-remove'>): CommandResult {
  const labels = command.labels.map((ref) => resolveLabel(context.board, ref))
  const duplicate = labels.find((label, index) => labels.findIndex((entry) => entry.id === label.id) !== index)
  if (duplicate) throw new BoardCommandRefusal(`label "${duplicate.id}" is named more than once`, 'name every label at most once')
  const removed = new Set(labels.map((label) => label.id))
  const intended = { ...context.board, labels: context.board.labels.filter((label) => !removed.has(label.id)) }
  const shapes = { ...context.shapes, labels: Object.fromEntries(Object.entries(context.shapes.labels).filter(([id]) => !removed.has(id))) }
  return settled(context, intended, shapes, { touched: [...removed], adjustments: [] })
}

function labelSet(context: CommandContext, command: BoardCommandOf<'label-set'>): CommandResult {
  const current = resolveLabel(context.board, command.label)
  const text = command.text
  const textChanged = text !== undefined && text !== current.text
  const clampedWidth = typeof command.width === 'number' ? Math.max(LABEL_MIN_WIDTH, command.width) : command.width
  let width = current.width
  if (clampedWidth === null) width = undefined
  else if (clampedWidth !== undefined) width = clampedWidth
  const widthChanged = width !== current.width
  let label: BoardLabel = textChanged || widthChanged ? withLabelWidth({ ...current, ...(textChanged ? { text } : {}) }, width) : current
  let shapes = context.shapes
  const adjustments: BoardEditAdjustment[] = []
  if (typeof command.width === 'number' && clampedWidth !== command.width)
    adjustments.push({
      command: context.command,
      kind: 'width-clamped',
      id: current.id,
      detail: `Clamped label "${current.id}" width to ${String(LABEL_MIN_WIDTH)}.`,
    })
  if (textChanged || widthChanged) {
    const sized = sizedLabel(context, label)
    label = sized.label
    shapes = { ...shapes, labels: { ...shapes.labels, [label.id]: sized.shape } }
    adjustments.push(sized.adjustment)
  }
  let intended: Board = { ...context.board, labels: context.board.labels.map((entry) => (entry.id === label.id ? label : entry)) }
  if (command.target) {
    const placement = placeBoardEntityTarget(intended, shapes, { kind: 'label', id: label.id }, command.target)
    intended = placement.board
    adjustments.push(...placementAdjustments(context, placement))
    return settled(context, intended, shapes, {
      touched: [label.id],
      adjustments,
      usedEstimatedLabels: placementEstimatedLabels(placement),
    })
  }
  return settled(context, intended, shapes, { touched: [label.id], adjustments })
}

export const LABEL_COMMAND_HANDLERS: Record<
  Extract<BoardCommand['type'], 'label-add' | 'label-remove' | 'label-set'>,
  BoardCommandHandler
> = {
  'label-add': (context, command) => {
    if (command.type !== 'label-add') throw new BoardCommandRefusal('label-add received another command', 'pass label-add')
    return labelAdd(context, command)
  },
  'label-remove': (context, command) => {
    if (command.type !== 'label-remove') throw new BoardCommandRefusal('label-remove received another command', 'pass label-remove')
    return labelRemove(context, command)
  },
  'label-set': (context, command) => {
    if (command.type !== 'label-set') throw new BoardCommandRefusal('label-set received another command', 'pass label-set')
    return labelSet(context, command)
  },
}

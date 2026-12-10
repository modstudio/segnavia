import type { Board, BoardItem } from './board.ts'
import {
  type BoardCommandHandler,
  type CommandContext,
  type CommandResult,
  newEntityId,
  placementAdjustments,
  placementEstimatedLabels,
  requireShapes,
  settled,
  shapeAdjustments,
} from './board-command-core.ts'
import { BoardCommandRefusal, requireItemShape, resolveItem, resolveItems, resolveSection } from './board-command-resolvers.ts'
import { placeBoardTarget } from './board-command-targets.ts'
import type { BoardCommand, BoardCommandOf } from './board-commands.ts'
import { addItem, type BoardItemAnchor, MIN_BOARD_ITEM_WIDTH, removeItems, resizeItem } from './board-edit.ts'
import type { BoardEditAdjustment } from './board-edit-result.ts'
import { arrange, type BoardShapes, defaultGridColumns } from './board-geometry.ts'
import { cellsInOrder, removeFromGrid } from './board-section-grid.ts'
import { SECTION_GAP, SECTION_PADDING, SECTION_TITLE_ROOM } from './board-sections.ts'
import { resolvedShape } from './board-shapes.ts'

export const DEFAULT_BOARD_ITEM_WIDTH = 320

function requirePositiveWidth(width: number): void {
  if (!(width > 0)) throw new BoardCommandRefusal(`width ${String(width)} is not positive`, 'pass a width greater than zero')
}

function addShape(
  context: CommandContext,
  command: BoardCommandOf<'item-add'>,
  id: string,
): { shapes: BoardShapes; provisionalId?: string } {
  const sameAddress = context.board.items.find((item) => item.address === command.address)
  if (sameAddress && sameAddress.kind !== command.kind)
    throw new BoardCommandRefusal(
      `address "${command.address}" belongs to a ${sameAddress.kind} item instead of ${command.kind}`,
      `pass a ${command.kind} fact for a distinct address`,
    )
  const fact = context.options.facts?.[command.address]
  if (fact) {
    if (fact.kind !== command.kind)
      throw new BoardCommandRefusal(
        `address "${command.address}" has a ${fact.kind} shape fact instead of ${command.kind}`,
        `pass a ${command.kind} fact for address "${command.address}"`,
      )
    return { shapes: { ...context.shapes, items: { ...context.shapes.items, [id]: resolvedShape(fact) } } }
  }
  const shape = sameAddress ? context.shapes.items[sameAddress.id] : undefined
  if (!shape)
    throw new BoardCommandRefusal(
      `address "${command.address}" has no resolved shape`,
      `pass its resolved fact in options.facts["${command.address}"]`,
    )
  const provisionalId = context.provisional.has(sameAddress?.id ?? '') ? id : undefined
  return {
    shapes: { ...context.shapes, items: { ...context.shapes.items, [id]: shape } },
    ...(provisionalId === undefined ? {} : { provisionalId }),
  }
}

function itemAdd(context: CommandContext, command: BoardCommandOf<'item-add'>): CommandResult {
  const identity = newEntityId(context, command.id, 'item')
  const { id } = identity
  const width = command.width ?? DEFAULT_BOARD_ITEM_WIDTH
  requirePositiveWidth(width)
  const supplied = addShape(context, command, id)
  const item: BoardItem = { id, kind: command.kind, address: command.address, x: 0, y: 0, width }
  const added = addItem(context.board, item)
  requireShapes(added, supplied.shapes)
  const placement = placeBoardTarget(added, supplied.shapes, [id], command.target)
  const adjustments: BoardEditAdjustment[] = []
  if (identity.adjustment) adjustments.push(identity.adjustment)
  if (command.width === undefined)
    adjustments.push({
      command: context.command,
      kind: 'default-width',
      id,
      detail: `Used the default item width ${String(DEFAULT_BOARD_ITEM_WIDTH)}.`,
    })
  if (supplied.provisionalId)
    adjustments.push({
      command: context.command,
      kind: 'provisional-shape',
      id,
      detail: `Used the provisional shape supplied for address "${command.address}".`,
    })
  adjustments.push(...placementAdjustments(context, placement))
  return settled(context, placement.board, supplied.shapes, {
    touched: [id],
    adjustments,
    usedEstimatedLabels: placementEstimatedLabels(placement),
  })
}

function itemRemove(context: CommandContext, command: BoardCommandOf<'item-remove'>): CommandResult {
  const items = resolveItems(context.board, command.items)
  const ids = items.map((item) => item.id)
  const intended = removeItems(removeFromGrid(context.board, context.shapes, ids), ids)
  const shapeUsers = ids.filter((id) => context.board.sections.some((section) => section.layout !== 'manual' && section.items.includes(id)))
  return settled(context, intended, context.shapes, { touched: ids, adjustments: shapeAdjustments(context, shapeUsers) })
}

function itemMove(context: CommandContext, command: BoardCommandOf<'item-move'>): CommandResult {
  const items = resolveItems(context.board, command.items)
  const ids = items.map((item) => item.id)
  requireShapes(context.board, context.shapes)
  const placement = placeBoardTarget(context.board, context.shapes, ids, command.target)
  return settled(context, placement.board, context.shapes, {
    touched: ids,
    adjustments: [...shapeAdjustments(context, ids), ...placementAdjustments(context, placement)],
    usedEstimatedLabels: placementEstimatedLabels(placement),
  })
}

type LogicalAnchor = NonNullable<BoardCommandOf<'item-resize'>['anchor']>
const PHYSICAL_ANCHOR: Record<Board['direction'], Record<LogicalAnchor, BoardItemAnchor>> = {
  ltr: { 'top-start': 'top-left', 'top-end': 'top-right', 'bottom-start': 'bottom-left', 'bottom-end': 'bottom-right' },
  rtl: { 'top-start': 'top-right', 'top-end': 'top-left', 'bottom-start': 'bottom-right', 'bottom-end': 'bottom-left' },
}

export function physicalItemAnchor(direction: Board['direction'], anchor: LogicalAnchor): BoardItemAnchor {
  return PHYSICAL_ANCHOR[direction][anchor]
}

function itemResize(context: CommandContext, command: BoardCommandOf<'item-resize'>): CommandResult {
  requirePositiveWidth(command.width)
  const item = resolveItem(context.board, command.item)
  const shape = requireItemShape(context.shapes, item.id)
  const anchor = physicalItemAnchor(context.board.direction, command.anchor ?? 'top-start')
  const width = Math.max(MIN_BOARD_ITEM_WIDTH, command.width)
  const adjustments = shapeAdjustments(context, [item.id])
  if (!command.anchor)
    adjustments.push({
      command: context.command,
      kind: 'default-anchor',
      id: item.id,
      detail: `Kept the item's logical start edge and top fixed.`,
    })
  if (width !== command.width)
    adjustments.push({
      command: context.command,
      kind: 'width-clamped',
      id: item.id,
      detail: `Clamped width ${String(command.width)} to the minimum ${String(MIN_BOARD_ITEM_WIDTH)}.`,
    })
  const intended = resizeItem(context.board, {
    id: item.id,
    width,
    anchor,
    heightAt: (value) => (value * shape.height) / shape.width,
  })
  return settled(context, intended, context.shapes, { touched: [item.id], adjustments })
}

function arrangeSection(context: CommandContext, command: BoardCommandOf<'arrange'>): CommandResult {
  if (command.section === undefined) throw new BoardCommandRefusal('arrange has no section', 'pass a section to arrange one section')
  const section = resolveSection(context.board, command.section)
  const columns = command.columns ?? defaultGridColumns(section.items.length)
  const cells = cellsInOrder(section.items, columns)
  const intended = {
    ...context.board,
    sections: context.board.sections.map((entry) => (entry.id === section.id ? { ...entry, layout: 'auto' as const, cells } : entry)),
  }
  const adjustments = shapeAdjustments(context, section.items)
  if (command.columns === undefined)
    adjustments.push({ command: context.command, kind: 'default-columns', id: section.id, detail: `Used ${String(columns)} grid columns.` })
  adjustments.push({
    command: context.command,
    kind: 'default-gap',
    id: section.id,
    detail: `Used the board section gap ${String(SECTION_GAP)}.`,
  })
  if (section.layout === 'manual')
    adjustments.push({
      command: context.command,
      kind: 'auto-layout',
      id: section.id,
      detail: `Changed section "${section.id}" to auto layout for its grid.`,
    })
  return settled(context, intended, context.shapes, { touched: [section.id, ...section.items], adjustments })
}

function arrangeBoard(context: CommandContext, command: BoardCommandOf<'arrange'>): CommandResult {
  requireShapes(context.board, context.shapes)
  const intended = arrange(context.board, context.shapes, {
    layout: 'grid',
    gap: SECTION_GAP,
    columns: command.columns,
    sectionPadding: SECTION_PADDING + SECTION_TITLE_ROOM,
  })
  const adjustments: BoardEditAdjustment[] = []
  if (command.columns === undefined)
    adjustments.push({
      command: context.command,
      kind: 'default-columns',
      id: 'board',
      detail: "Used the board grid's automatic column count.",
    })
  adjustments.push({ command: context.command, kind: 'default-gap', id: 'board', detail: `Used the board gap ${String(SECTION_GAP)}.` })
  return settled(context, intended, context.shapes, { touched: context.board.items.map((item) => item.id), adjustments })
}

function arrangeCommand(context: CommandContext, command: BoardCommandOf<'arrange'>): CommandResult {
  return command.section ? arrangeSection(context, command) : arrangeBoard(context, command)
}

export const ITEM_COMMAND_HANDLERS: Record<
  Extract<BoardCommand['type'], 'item-add' | 'item-remove' | 'item-move' | 'item-resize' | 'arrange'>,
  BoardCommandHandler
> = {
  'item-add': (context, command) => {
    if (command.type !== 'item-add') throw new BoardCommandRefusal('item-add received another command', 'pass item-add')
    return itemAdd(context, command)
  },
  'item-remove': (context, command) => {
    if (command.type !== 'item-remove') throw new BoardCommandRefusal('item-remove received another command', 'pass item-remove')
    return itemRemove(context, command)
  },
  'item-move': (context, command) => {
    if (command.type !== 'item-move') throw new BoardCommandRefusal('item-move received another command', 'pass item-move')
    return itemMove(context, command)
  },
  'item-resize': (context, command) => {
    if (command.type !== 'item-resize') throw new BoardCommandRefusal('item-resize received another command', 'pass item-resize')
    return itemResize(context, command)
  },
  arrange: (context, command) => {
    if (command.type !== 'arrange') throw new BoardCommandRefusal('arrange received another command', 'pass arrange')
    return arrangeCommand(context, command)
  },
}

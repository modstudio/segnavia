import type { Board, BoardSection } from './board.ts'
import {
  type BoardCommandHandler,
  type CommandContext,
  type CommandResult,
  newEntityId,
  placementAdjustments,
  placementEstimatedLabels,
  settled,
  shapeAdjustments,
} from './board-command-core.ts'
import { BoardCommandRefusal, requireItemShape, resolveItems, resolveSection } from './board-command-resolvers.ts'
import { placeBoardEntityTarget } from './board-command-targets.ts'
import type { BoardCommand, BoardCommandOf } from './board-commands.ts'
import { removeItems } from './board-edit.ts'
import type { BoardEditAdjustment } from './board-edit-result.ts'
import { defaultGridColumns, itemRectangle } from './board-geometry.ts'
import { cellsInOrder, deriveSectionCells, layoutSection, removeFromGrid } from './board-section-grid.ts'
import { fitSection, SECTION_MIN_SIZE } from './board-sections.ts'
import { withoutFields } from './closed-object.ts'

function requireUniqueTitle(board: Board, title: string, except?: string): void {
  const duplicate = board.sections.find((section) => section.id !== except && section.title === title)
  if (duplicate)
    throw new BoardCommandRefusal(
      `section title "${title}" already belongs to section "${duplicate.id}"`,
      'pick a title no other section has',
    )
}

function memberStart(board: Board, context: CommandContext, ids: readonly string[]) {
  const boxes = ids.map((id) => {
    const item = board.items.find((entry) => entry.id === id)
    if (!item) throw new BoardCommandRefusal(`item id "${id}" does not exist`, 'pass the id or unique address of an existing item')
    return itemRectangle(item, context.shapes)
  })
  return {
    x: board.direction === 'rtl' ? Math.max(...boxes.map((box) => box.x + box.width)) : Math.min(...boxes.map((box) => box.x)),
    y: Math.min(...boxes.map((box) => box.y)),
  }
}

function membershipAdjustments(context: CommandContext, ids: readonly string[], sectionId: string): BoardEditAdjustment[] {
  return context.board.sections.flatMap((section) =>
    ids
      .filter((id) => section.items.includes(id))
      .map((id) => ({
        command: context.command,
        kind: 'membership-moved' as const,
        id,
        detail: `Moved item "${id}" out of section "${section.id}" into section "${sectionId}".`,
      })),
  )
}

interface AddedSectionInput {
  context: CommandContext
  command: BoardCommandOf<'section-add'>
  id: string
  ids: string[]
  start: { x: number; y: number }
  layout: BoardSection['layout']
}

function addedSection({ context, command, id, ids, start, layout }: AddedSectionInput): BoardSection {
  return {
    id,
    title: command.title,
    layout,
    items: ids,
    rectangle: { x: boardStartX(context.board.direction, start.x, SECTION_MIN_SIZE.width), y: start.y, ...SECTION_MIN_SIZE },
    ...(layout === 'auto' ? { cells: cellsInOrder(ids, defaultGridColumns(ids.length)) } : {}),
  }
}

function addedSectionIdentity(context: CommandContext, command: BoardCommandOf<'section-add'>): ReturnType<typeof newEntityId> {
  requireUniqueTitle(context.board, command.title)
  return newEntityId(context, command.id, 'section')
}

function sectionAdd(context: CommandContext, command: BoardCommandOf<'section-add'>): CommandResult {
  const identity = addedSectionIdentity(context, command)
  const members = resolveItems(context.board, command.items ?? [])
  const ids = members.map((item) => item.id)
  for (const id of ids) requireItemShape(context.shapes, id)
  const layout = command.layout ?? 'auto'
  const adjustments: BoardEditAdjustment[] = []
  if (identity.adjustment) adjustments.push(identity.adjustment)
  if (command.layout === undefined)
    adjustments.push({ command: context.command, kind: 'default-layout', id: identity.id, detail: 'Used auto layout for the new section.' })
  adjustments.push(...membershipAdjustments(context, ids, identity.id))
  const removed = removeFromGrid(context.board, context.shapes, ids)
  const start = ids.length ? memberStart(removed, context, ids) : { x: 0, y: 0 }
  const section = addedSection({ context, command, id: identity.id, ids, start, layout })
  let intended: Board = { ...removed, sections: [...removed.sections, section] }
  intended = layout === 'auto' ? layoutSection(intended, context.shapes, identity.id) : fitSection(intended, context.shapes, identity.id)
  if (ids.length > 0 && !command.target && context.board.direction === 'rtl') {
    const laidOut = intended.sections.find((entry) => entry.id === identity.id)
    if (laidOut)
      intended = placeBoardEntityTarget(
        intended,
        context.shapes,
        { kind: 'section', id: identity.id },
        { at: { x: start.x - laidOut.rectangle.width, y: start.y } },
      ).board
  }
  if (command.target) {
    const placement = placeBoardEntityTarget(intended, context.shapes, { kind: 'section', id: identity.id }, command.target)
    intended = placement.board
    adjustments.push(...placementAdjustments(context, placement))
    return settled(context, intended, context.shapes, {
      touched: [identity.id, ...ids],
      adjustments: [...shapeAdjustments(context, ids), ...adjustments],
      usedEstimatedLabels: placementEstimatedLabels(placement),
    })
  } else if (ids.length === 0) {
    const placement = placeBoardEntityTarget(intended, context.shapes, { kind: 'section', id: identity.id }, { free: true })
    intended = placement.board
    adjustments.push({
      command: context.command,
      kind: 'default-target',
      id: identity.id,
      detail: 'Placed the empty section at the first free spot.',
    })
  }
  return settled(context, intended, context.shapes, {
    touched: [identity.id, ...ids],
    adjustments: [...shapeAdjustments(context, ids), ...adjustments],
  })
}

function boardStartX(direction: Board['direction'], start: number, width: number): number {
  return direction === 'rtl' ? start - width : start
}

/** Item ids released when the named sections are removed without their members. */
export function releasedSectionMembers(board: Board, sectionIds: ReadonlySet<string>): string[] {
  return [...new Set(board.sections.filter((section) => sectionIds.has(section.id)).flatMap((section) => section.items))]
}

function sectionRemove(context: CommandContext, command: BoardCommandOf<'section-remove'>): CommandResult {
  const section = resolveSection(context.board, command.section)
  let intended: Board = { ...context.board, sections: context.board.sections.filter((entry) => entry.id !== section.id) }
  if (command.members === 'remove') intended = removeItems(intended, section.items)
  return settled(context, intended, context.shapes, { touched: [section.id, ...section.items], adjustments: [] })
}

function memberMismatch(section: BoardSection, ids: readonly string[]): { missing: string[]; extra: string[] } {
  const expected = new Set(section.items)
  const actual = new Set(ids)
  return { missing: section.items.filter((id) => !actual.has(id)), extra: ids.filter((id) => !expected.has(id)) }
}

interface SectionLayoutChange {
  context: CommandContext
  section: BoardSection
  nextSection: BoardSection
  requested: readonly string[] | undefined
  layout: BoardCommandOf<'section-set'>['layout']
  adjustments: BoardEditAdjustment[]
}

function withSectionLayout({ context, section, nextSection, requested, layout, adjustments }: SectionLayoutChange): BoardSection {
  const nextLayout = layout ?? section.layout ?? 'auto'
  if (nextLayout === 'manual') {
    return withoutFields(nextSection, ['cells'])
  }
  if (section.layout === 'manual' && layout === 'auto') {
    const staged = { ...context.board, sections: context.board.sections.map((entry) => (entry.id === section.id ? nextSection : entry)) }
    adjustments.push({
      command: context.command,
      kind: 'auto-layout',
      id: section.id,
      detail: `Changed section "${section.id}" to auto layout.`,
    })
    return { ...nextSection, cells: deriveSectionCells(staged, context.shapes, section.id) }
  }
  if (requested) {
    const sourceCells = section.cells ?? deriveSectionCells(context.board, context.shapes, section.id)
    const columns = Math.max(1, ...sourceCells.map((cell) => cell.column + 1))
    return { ...nextSection, cells: cellsInOrder(requested, columns) }
  }
  if (layout === 'auto' && !nextSection.cells) {
    const staged = { ...context.board, sections: context.board.sections.map((entry) => (entry.id === section.id ? nextSection : entry)) }
    return { ...nextSection, cells: deriveSectionCells(staged, context.shapes, section.id) }
  }
  return nextSection
}

function sectionSet(context: CommandContext, command: BoardCommandOf<'section-set'>): CommandResult {
  const section = resolveSection(context.board, command.section)
  if (command.title !== undefined) requireUniqueTitle(context.board, command.title, section.id)
  const requested = command.items ? resolveItems(context.board, command.items).map((item) => item.id) : undefined
  if (requested) {
    const mismatch = memberMismatch(section, requested)
    if (mismatch.missing.length || mismatch.extra.length)
      throw new BoardCommandRefusal(
        `section "${section.id}" member order is missing [${mismatch.missing.join(', ')}] and has extra [${mismatch.extra.join(', ')}]`,
        `pass every current member of section "${section.id}" exactly once and no other items`,
      )
  }
  const adjustments: BoardEditAdjustment[] = []
  const changedSection: BoardSection = {
    ...section,
    ...(command.title !== undefined ? { title: command.title } : {}),
    ...(requested ? { items: requested } : {}),
    ...(command.layout !== undefined ? { layout: command.layout } : {}),
  }
  const wasManual = section.layout === 'manual'
  const nextLayout = command.layout ?? section.layout ?? 'auto'
  const nextSection = withSectionLayout({ context, section, nextSection: changedSection, requested, layout: command.layout, adjustments })
  let intended: Board = {
    ...context.board,
    sections: context.board.sections.map((entry) => (entry.id === section.id ? nextSection : entry)),
  }
  if (nextLayout !== 'manual' && (requested || (wasManual && command.layout === 'auto')))
    intended = layoutSection(intended, context.shapes, section.id)
  return settled(context, intended, context.shapes, {
    touched: [section.id, ...section.items],
    adjustments: [...shapeAdjustments(context, section.items), ...adjustments],
  })
}

export const SECTION_COMMAND_HANDLERS: Record<
  Extract<BoardCommand['type'], 'section-add' | 'section-remove' | 'section-set'>,
  BoardCommandHandler
> = {
  'section-add': (context, command) => {
    if (command.type !== 'section-add') throw new BoardCommandRefusal('section-add received another command', 'pass section-add')
    return sectionAdd(context, command)
  },
  'section-remove': (context, command) => {
    if (command.type !== 'section-remove') throw new BoardCommandRefusal('section-remove received another command', 'pass section-remove')
    return sectionRemove(context, command)
  },
  'section-set': (context, command) => {
    if (command.type !== 'section-set') throw new BoardCommandRefusal('section-set received another command', 'pass section-set')
    return sectionSet(context, command)
  },
}

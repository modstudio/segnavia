import type { z } from 'zod'

// The board's minimum width is about one em: the smallest width that holds one glyph at the board's label text size, in board units.
export const LABEL_MIN_WIDTH = 16

interface BoardValue {
  items: { id: string; kind: string; address: string }[]
  labels: { id: string; width?: number | undefined }[]
  sections: {
    id: string
    items: string[]
    layout?: 'auto' | 'manual' | undefined
    cells?: { id: string; row: number; column: number }[] | undefined
  }[]
}

function refineLabelWidth(label: BoardValue['labels'][number], index: number, ctx: z.RefinementCtx): void {
  if (label.width === undefined || label.width >= LABEL_MIN_WIDTH) return
  const message =
    `label "${label.id}" width ${String(label.width)} is below the minimum ${String(LABEL_MIN_WIDTH)}; provide a width of at ` +
    `least ${String(LABEL_MIN_WIDTH)}`
  ctx.addIssue({ code: 'custom', path: ['labels', index, 'width'], message })
}

function refineUniqueIds(board: BoardValue, ctx: z.RefinementCtx): void {
  const ids = new Set<string>()
  const checkIds = (entries: { id: string }[], listName: 'items' | 'labels' | 'sections') => {
    entries.forEach((entry, index) => {
      if (ids.has(entry.id)) {
        ctx.addIssue({
          code: 'custom',
          path: [listName, index, 'id'],
          message: `id "${entry.id}" is duplicated across board items, labels and sections; use a unique id`,
        })
      }
      ids.add(entry.id)
    })
  }
  checkIds(board.items, 'items')
  checkIds(board.labels, 'labels')
  checkIds(board.sections, 'sections')
}

function refineSharedAddresses(board: BoardValue, ctx: z.RefinementCtx): void {
  const itemsByAddress = new Map<string, BoardValue['items'][number]>()
  board.items.forEach((item, index) => {
    const shared = itemsByAddress.get(item.address)
    if (shared && shared.kind !== item.kind) {
      ctx.addIssue({
        code: 'custom',
        path: ['items', index, 'address'],
        message:
          `board items "${shared.id}" and "${item.id}" share address "${item.address}" with kinds ` +
          `${shared.kind} and ${item.kind}; one address names one asset, so give each kind its own address`,
      })
    } else if (!shared) itemsByAddress.set(item.address, item)
  })
}

function refineSectionMembers(
  section: BoardValue['sections'][number],
  sectionIndex: number,
  itemIds: Set<string>,
  ctx: z.RefinementCtx,
): void {
  section.items.forEach((id, itemIndex) => {
    if (!itemIds.has(id)) {
      ctx.addIssue({
        code: 'custom',
        path: ['sections', sectionIndex, 'items', itemIndex],
        message: `section member "${id}" is not a board item id; use the id of an existing item`,
      })
    }
  })
}

function refineCells(section: BoardValue['sections'][number], sectionIndex: number, itemIds: Set<string>, ctx: z.RefinementCtx): void {
  refineSectionMembers(section, sectionIndex, itemIds, ctx)
  if (section.layout === 'manual' || !section.cells) return
  const members = new Set(section.items)
  const positions = new Set<string>()
  const cellIds = new Set<string>()
  section.cells.forEach((cell, cellIndex) => {
    const path = ['sections', sectionIndex, 'cells', cellIndex]
    if (!members.has(cell.id))
      ctx.addIssue({
        code: 'custom',
        path,
        message: `section "${section.id}" cell "${cell.id}" is not a member; use the id of a section member`,
      })
    if (!Number.isInteger(cell.row) || cell.row < 0 || !Number.isInteger(cell.column) || cell.column < 0)
      ctx.addIssue({
        code: 'custom',
        path,
        message: `section "${section.id}" cell "${cell.id}" has an invalid track index; use non-negative integer row and column indexes`,
      })
    const position = `${String(cell.row)}:${String(cell.column)}`
    if (positions.has(position)) {
      const message =
        `section "${section.id}" cell "${cell.id}" shares position (${String(cell.row)}, ${String(cell.column)}); give every cell a ` +
        `unique position`
      ctx.addIssue({ code: 'custom', path, message })
    }
    positions.add(position)
    if (cellIds.has(cell.id))
      ctx.addIssue({
        code: 'custom',
        path,
        message: `section "${section.id}" cell "${cell.id}" is duplicated; provide exactly one cell for each member`,
      })
    cellIds.add(cell.id)
  })
  for (const id of section.items)
    if (!cellIds.has(id))
      ctx.addIssue({
        code: 'custom',
        path: ['sections', sectionIndex, 'cells'],
        message: `section "${section.id}" member "${id}" has no cell; add one cell for every member`,
      })
}

export function refineBoard(board: BoardValue, ctx: z.RefinementCtx): void {
  refineUniqueIds(board, ctx)
  board.labels.forEach((label, index) => {
    refineLabelWidth(label, index, ctx)
  })
  refineSharedAddresses(board, ctx)
  const itemIds = new Set(board.items.map((item) => item.id))
  board.sections.forEach((section, index) => {
    refineCells(section, index, itemIds, ctx)
  })
}

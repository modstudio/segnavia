import { paginateColumns, spaceBeforeFirstLine } from './paginate-columns.ts'
import { lineExtent } from './paginate-extent.ts'
import { paginateKeeps } from './paginate-keeps.ts'
import { measuredExtentFits } from './paginate-measure.ts'
import { paginateNotes } from './paginate-notes.ts'
import type {
  PaginateBlock,
  PaginateBookInput,
  PaginateBookRefusal,
  PaginateBookResult,
  PaginatePageFill,
  PaginatePageNote,
  PaginatePageRequest,
  PaginateUnit,
} from './paginate-types.ts'
import { resolveVariablesAcrossPages } from './paginate-variables.ts'

export function variablesForPages(input: PaginateBookInput, result: PaginateBookResult): PaginateBookResult {
  const declarations = input.variables.filter((variable) => variable.kind === 'text')
  const variables = resolveVariablesAcrossPages(
    result.pages,
    (page) => {
      const placed: PaginateUnit[] = []
      for (const window of page.windows) {
        const flow = input.flows.find((candidate) => candidate.id === window.flow)
        if (!flow || flow.kind === 'fixed') continue
        for (const block of flow.blocks) {
          block.lines.forEach((line, index) => {
            if (line.top >= window.start && line.bottom <= window.end) {
              placed.push({ flowId: flow.id, block, index, top: line.top, bottom: line.bottom, refs: [] })
            }
          })
        }
      }
      return placed
    },
    declarations,
  )
  return { ...result, pages: result.pages.map((page, index) => ({ ...page, variables: variables[index] ?? {} })) }
}

export interface FillGeometry {
  textHeight: number
  spaceBefore: number
}

function used(input: PaginateBookInput, page: FillGeometry, placed: PaginateUnit[], fragments: PaginatePageNote[]): number {
  const { textHeight, spaceBefore } = page
  return (
    paginateColumns(placed, spaceBefore, textHeight).height +
    paginateNotes({ op: 'space', notes: input.notes, geometry: { ...input.geometry, textHeight }, fragments })
  )
}

function withNotes<T extends object>(
  input: PaginateBookInput,
  page: FillGeometry,
  extra: T,
): {
  notes: PaginateBookInput['notes']
  geometry: PaginateBookInput['geometry'] & { textHeight: number }
  used: (placed: PaginateUnit[], fragments: PaginatePageNote[]) => number
} & T {
  const { textHeight } = page
  return {
    notes: input.notes,
    geometry: { ...input.geometry, textHeight },
    used: (placed: PaginateUnit[], fragments: PaginatePageNote[]) => used(input, page, placed, fragments),
    ...extra,
  }
}

function blockRefusal(block: PaginateBlock, textArea = 'the text area'): PaginateBookRefusal {
  const position = `chapter ${String(block.position.chapter)} block ${String(block.position.block)}`
  return {
    tag: block.tag,
    position: block.position,
    message:
      `The ${block.tag} at ${position} could not establish a fit in ${textArea}; ` +
      'shorten it or increase the text-area height to clear this refusal.',
  }
}

function blockForNote(input: PaginateBookInput, id: string): PaginateBlock | undefined {
  for (const flow of input.flows) {
    if (flow.kind === 'fixed') continue
    for (const candidate of flow.blocks) {
      if (candidate.footnoteRefs?.some((ref) => ref.note === id)) return candidate
    }
  }
  return undefined
}

function noteFitRefusal(input: PaginateBookInput, id: string): PaginateBookRefusal {
  const clears = 'use a taller text area or a shorter note line to clear this refusal.'
  const found = blockForNote(input, id)
  if (!found) return { note: id, message: `Note ${id} could not establish a fit for a note line in the text area; ${clears}` }
  const where = `chapter ${String(found.position.chapter)} block ${String(found.position.block)}`
  return {
    tag: found.tag,
    position: found.position,
    message: `The ${found.tag} at ${where} could not establish a fit for a note line in the text area; ${clears}`,
  }
}

function lineTooTall(unit: PaginateUnit, textHeight: number): boolean {
  const extent = lineExtent(unit)
  return !measuredExtentFits(extent.end - extent.start, textHeight)
}

function fittedSpaceBefore(input: PaginateBookInput, page: FillGeometry, unit: PaginateUnit, fragments: PaginatePageNote[]): number {
  const measured = spaceBeforeFirstLine(unit, Math.max(0, lineExtent(unit).start))
  const room = used(input, { ...page, spaceBefore: 0 }, [unit], fragments)
  return Math.min(measured, Math.max(0, page.textHeight - room))
}

function greedyFill(
  input: PaginateBookInput,
  state: { placed: PaginateUnit[]; fragments: PaginatePageNote[] },
  request: { units: PaginateUnit[]; index: number; page: FillGeometry },
): { placed: PaginateUnit[]; fragments: PaginatePageNote[]; index: number; page: FillGeometry } {
  const { placed, fragments } = state
  const { units, index } = request
  let page = request.page
  let next = index
  let notes = fragments
  while (next < units.length) {
    const unit = units[next]
    if (!unit || lineTooTall(unit, page.textHeight)) break
    if (placed.length > 0 && (unit.breakBefore || (unit.index === 0 && unit.block.breakBefore))) break
    if (placed.at(-1)?.block.breakAfter && unit.index === 0) break
    const allocated = paginateNotes(withNotes(input, page, { op: 'allocate', placed, fragments: notes, unit }))
    if (!allocated) break
    if (placed.length === 0) page = { ...page, spaceBefore: fittedSpaceBefore(input, page, unit, allocated) }
    placed.push(unit)
    notes = allocated
    next += 1
  }
  return { placed, fragments: notes, index: next, page }
}

function forcePlace(input: PaginateBookInput, unit: PaginateUnit, page: FillGeometry, textArea: string | undefined): PaginatePageFill {
  if (lineTooTall(unit, page.textHeight)) {
    return { placed: [], fragments: [], spaceBefore: 0, index: 0, pending: [], refusal: blockRefusal(unit.block, textArea) }
  }
  const placed: PaginateUnit[] = []
  const fragments: PaginatePageNote[] = []
  const allocated = paginateNotes(withNotes(input, page, { op: 'allocate', placed, fragments, unit }))
  if (!allocated) return { placed: [], fragments: [], spaceBefore: 0, index: 0, pending: [], refusal: blockRefusal(unit.block, textArea) }
  return {
    placed: [unit],
    fragments: allocated,
    spaceBefore: 0,
    index: 0,
    pending: paginateNotes(withNotes(input, page, { op: 'leftover', fragments: allocated })),
  }
}

export function fillPage(input: PaginateBookInput, request: PaginatePageRequest): PaginatePageFill {
  const { units, index, pending, textHeight, textArea } = request
  const page: FillGeometry = { textHeight, spaceBefore: 0 }
  const held = paginateNotes(withNotes(input, page, { op: 'continue', pending }))
  const incoming = units[index]
  if (held.leftover.length === 0 && incoming && lineTooTall(incoming, textHeight)) {
    return { placed: [], fragments: [], spaceBefore: 0, index, pending, refusal: blockRefusal(incoming.block, textArea) }
  }
  const stuck = held.fragments.length === 0 ? held.leftover[0] : undefined
  if (stuck) return { placed: [], fragments: [], spaceBefore: 0, index, pending: held.leftover, refusal: noteFitRefusal(input, stuck.id) }
  if (held.leftover.length > 0) return { placed: [], fragments: held.fragments, spaceBefore: 0, index, pending: held.leftover }
  const filled = greedyFill(input, { placed: [], fragments: held.fragments }, { units, index, page })
  const placed = paginateKeeps(filled.placed, units[filled.index], textHeight, held.fragments.length > 0)
  const nextIndex = filled.index - (filled.placed.length - placed.length)
  const fragments = paginateNotes(withNotes(input, filled.page, { op: 'recompute', placed, seed: held.fragments }))
  if (placed.length > 0 || fragments.length > 0) {
    return {
      placed,
      fragments,
      spaceBefore: filled.page.spaceBefore,
      index: nextIndex,
      pending: paginateNotes(withNotes(input, filled.page, { op: 'leftover', fragments })),
    }
  }
  const unit = units[nextIndex]
  const leftoverNote = pending[0]
  if (!unit && leftoverNote)
    return { placed: [], fragments: [], spaceBefore: 0, index: nextIndex, pending, refusal: noteFitRefusal(input, leftoverNote.id) }
  if (!unit) return { placed: [], fragments: [], spaceBefore: 0, index: nextIndex, pending, done: true }
  const forced = forcePlace(input, unit, { textHeight, spaceBefore: 0 }, textArea)
  if (forced.refusal) return forced
  return { placed: forced.placed, fragments: forced.fragments, spaceBefore: 0, index: nextIndex + 1, pending: forced.pending }
}

export const PAGINATE_BOOK_FILL_FUNCTIONS = [
  variablesForPages,
  used,
  withNotes,
  blockRefusal,
  blockForNote,
  noteFitRefusal,
  lineTooTall,
  fittedSpaceBefore,
  greedyFill,
  forcePlace,
  fillPage,
]

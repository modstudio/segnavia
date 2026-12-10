import { internalWindowEdge } from './paginate-extent.ts'
import type {
  PaginateBlock,
  PaginateBookInput,
  PaginateBookPage,
  PaginateBookRefusal,
  PaginateFlow,
  PaginatePageFill,
  PaginatePageNote,
  PaginateSequence,
  PaginateUnit,
} from './paginate-types.ts'
import { initialParentSelection } from './parent-selection.ts'

export interface PaginateSequenceContext {
  input: PaginateBookInput
  fillPage: (
    ...args: [units: PaginateUnit[], index: number, pending: PaginatePageNote[], textHeight: number, textArea?: string]
  ) => PaginatePageFill
  faceOf: (index: number, direction: 'ltr' | 'rtl') => { face: 'recto' | 'verso'; side: 'left' | 'right' }
}

export interface PaginateSequenceState {
  part: PaginateSequence
  pages: PaginateBookPage[]
  physicalOffset: number
}

export function sequenceSelected(
  context: PaginateSequenceContext,
  ...args: [
    flow: PaginateFlow,
    opening: boolean,
    blank: boolean,
    role: 'body' | 'fixed' | undefined,
    pageIndex: number,
    rules?: PaginateFlow['parentRules'],
  ]
): { parent: string; face: 'recto' | 'verso'; side: 'left' | 'right' } {
  const [flow, opening, blank, role, pageIndex, rules = flow.parentRules] = args
  return initialParentSelection(
    flow,
    { opening, blank, ...(role ? { role } : {}), pageIndex, ...(rules ? { rules } : {}) },
    context.input.settings.direction,
    context.faceOf,
  )
}

export function sequencePageHeight(context: PaginateSequenceContext, flow: PaginateFlow, parent: string): number {
  return (
    (flow.pageGeometry === undefined ? undefined : context.input.geometryParents?.[flow.pageGeometry]?.[parent]?.height) ??
    context.input.parents[parent]?.height ??
    0
  )
}

export function notesOnlyOpeningPage(page: PaginatePageFill, opener: boolean): boolean {
  return opener && page.placed.length === 0 && page.fragments.length > 0 && !page.refusal
}

export function columnRefusal(block: PaginateBlock): PaginateBookRefusal | undefined {
  const ceiling = 12
  const count = block.columns
  if (count === undefined || (Number.isInteger(count) && count >= 1 && count <= ceiling)) return undefined
  const position = `chapter ${String(block.position.chapter)} block ${String(block.position.block)}`
  return {
    tag: block.tag,
    position: block.position,
    message: `The ${block.tag} at ${position} could not establish a column count; ` +
      'use an integer from 1 to 12 to clear this refusal.',
  }
}

export function pagesRefusal(flow: PaginateFlow): PaginateBookRefusal | undefined {
  if (flow.kind !== 'fixed' || (Number.isSafeInteger(flow.pages) && flow.pages >= 0)) return undefined
  return {
    flow: flow.id,
    message: `The ${flow.id} flow could not establish a page count; use a safe integer of 0 or more to clear this refusal.`,
  }
}

export function boundsRefusal(input: PaginateBookInput): PaginateBookRefusal | undefined {
  for (const flow of input.flows) {
    const pages = pagesRefusal(flow)
    if (pages) return pages
    if (flow.kind === 'fixed') continue
    for (const block of flow.blocks) {
      const columns = columnRefusal(block)
      if (columns) return columns
    }
  }
  return undefined
}

export function isFront(flow: PaginateFlow): boolean {
  if (flow.sequence !== undefined) return flow.sequence === 'front'
  return flow.kind === 'front' || flow.kind === 'contents'
}

export function unitsOf(flow: PaginateFlow): PaginateUnit[] {
  if (flow.kind === 'fixed') return []
  const units: PaginateUnit[] = []
  for (const block of flow.blocks) {
    for (const [index, line] of block.lines.entries()) {
      const previous = units.at(-1)
      const refs = (block.footnoteRefs ?? []).filter((ref) => ref.line === index).map((ref) => ref.note)
      const unit: PaginateUnit = { flowId: flow.id, block, index, ...line, refs }
      if (previous) {
        const edge = internalWindowEdge(previous, unit)
        unit.previousEdge = edge
        previous.nextEdge = edge
      }
      units.push(unit)
    }
  }
  return units
}

export function openingOf(input: PaginateBookInput, flow: PaginateFlow): 'recto' | 'verso' | 'any' {
  if (flow.opens === 'recto' || flow.opens === 'verso' || flow.opens === 'any') return flow.opens
  return input.settings.rectoOpenings ? 'recto' : 'any'
}

export function needsOpeningBlank(opens: 'recto' | 'verso' | 'any', count: number): boolean {
  const nextIsRecto = count % 2 === 0
  if (opens === 'recto') return !nextIsRecto
  if (opens === 'verso') return nextIsRecto
  return false
}

export function makeBlank(
  context: PaginateSequenceContext,
  state: PaginateSequenceState,
  flow: PaginateFlow,
): PaginateBookPage {
  const number = state.pages.length + 1
  const planned = sequenceSelected(context, flow, false, true, 'body', state.physicalOffset + number)
  return {
    kind: 'blank',
    number,
    sequence: state.part,
    flow: flow.id,
    role: 'blank',
    windows: [],
    notes: [],
    variables: {},
    blank: true,
    sectionOpening: false,
    parent: planned.parent,
    face: planned.face,
    side: planned.side,
    ...(flow.pageGeometry === undefined ? {} : { pageGeometry: flow.pageGeometry }),
  }
}

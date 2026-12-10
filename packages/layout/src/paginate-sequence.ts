import {
  boundsRefusal,
  columnRefusal,
  isFront,
  makeBlank,
  needsOpeningBlank,
  notesOnlyOpeningPage,
  openingOf,
  pagesRefusal,
  type PaginateSequenceContext,
  type PaginateSequenceState,
  sequencePageHeight,
  sequenceSelected,
  unitsOf,
} from './paginate-sequence-core.ts'
import {
  appendFixed,
  emitFlow,
  flushBeforeFixed,
  flushNotes,
  makeContent,
  makeFixed,
  paginateFlow,
  paginateFlowing,
} from './paginate-sequence-pages.ts'
import type {
  PaginateBookInput,
  PaginateBookResult,
  PaginateFlow,
  PaginatePageFill,
  PaginatePageNote,
  PaginateSequence as Sequence,
  PaginateUnit,
} from './paginate-types.ts'
import { finishedPaginateResult } from './parent-selection.ts'

function paginatePart(
  context: PaginateSequenceContext,
  flows: PaginateFlow[],
  part: Sequence,
  physicalOffset = 0,
): PaginateBookResult {
  const state: PaginateSequenceState = { part, pages: [], physicalOffset }
  let continued: PaginatePageNote[] = []
  let previous: PaginateFlow | undefined
  for (const flow of flows) {
    const result = emitFlow(context, state, flow, previous, continued)
    if (result.refusal) return { pages: state.pages, refusals: [result.refusal] }
    continued = result.continued
    previous = flow
  }
  const last = flows.at(-1)
  if (last) {
    const flushed = flushNotes(context, state, continued, last)
    if (flushed.refusal) return { pages: state.pages, refusals: [flushed.refusal] }
  }
  return { pages: state.pages, refusals: [] }
}

function paginateSequenceImplementation(context: PaginateSequenceContext): PaginateBookResult {
  const bounded = boundsRefusal(context.input)
  if (bounded) return { pages: [], refusals: [bounded] }
  const frontFlows = context.input.flows.filter(isFront)
  const bodyFlows = context.input.flows.filter((flow) => !isFront(flow))
  const front = paginatePart(context, frontFlows, 'front')
  const firstBody = bodyFlows[0]
  const lastFront = frontFlows.at(-1)
  const padFront = context.input.settings.rectoOpenings
    ? front.pages.length % 2 === 1
    : firstBody !== undefined && needsOpeningBlank(openingOf(context.input, firstBody), front.pages.length)
  if (front.pages.length > 0 && lastFront && padFront) {
    const state: PaginateSequenceState = { part: 'front', pages: front.pages, physicalOffset: 0 }
    front.pages.push(makeBlank(context, state, lastFront))
  }
  const body = paginatePart(context, bodyFlows, 'body', front.pages.length)
  return finishedPaginateResult(front, body, context.input)
}

export function paginateSequence(
  input: PaginateBookInput,
  fillPage: (
    ...args: [units: PaginateUnit[], index: number, pending: PaginatePageNote[], textHeight: number, textArea?: string]
  ) => PaginatePageFill,
  faceOf: (index: number, direction: 'ltr' | 'rtl') => { face: 'recto' | 'verso'; side: 'left' | 'right' },
): PaginateBookResult {
  return paginateSequenceImplementation({ input, fillPage, faceOf })
}

export const PAGINATE_SEQUENCE_FUNCTIONS = [
  sequenceSelected,
  sequencePageHeight,
  notesOnlyOpeningPage,
  columnRefusal,
  pagesRefusal,
  boundsRefusal,
  isFront,
  unitsOf,
  openingOf,
  needsOpeningBlank,
  makeBlank,
  makeContent,
  makeFixed,
  appendFixed,
  paginateFlowing,
  paginateFlow,
  flushNotes,
  flushBeforeFixed,
  emitFlow,
  paginatePart,
  paginateSequenceImplementation,
]

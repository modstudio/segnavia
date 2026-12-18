import { paginateColumns } from './paginate-columns.ts'
import {
  makeBlank,
  needsOpeningBlank,
  notesOnlyOpeningPage,
  openingOf,
  type PaginateSequenceContext,
  type PaginateSequenceState,
  sequencePageHeight,
  sequenceSelected,
  unitsOf,
} from './paginate-sequence-core.ts'
import type { PaginateBookPage, PaginateBookRefusal, PaginateFlow, PaginatePageNote, PaginateUnit } from './paginate-types.ts'
import type { BookPrintedPagePlan } from './printed-pages.ts'

export function makeContent(
  state: PaginateSequenceState,
  flow: PaginateFlow,
  content: {
    opener: boolean
    placed: PaginateUnit[]
    fragments: PaginatePageNote[]
    spaceBefore: number
    availableHeight?: number | undefined
    planned: Pick<BookPrintedPagePlan, 'parent' | 'face' | 'side'>
  },
): PaginateBookPage {
  const { opener, placed, fragments, spaceBefore, availableHeight, planned } = content
  const layout = paginateColumns(placed, spaceBefore, availableHeight)
  return {
    kind: state.part,
    number: state.pages.length + 1,
    sequence: state.part,
    flow: flow.id,
    role: opener ? 'opener' : 'body',
    windows: layout.windows,
    notes: fragments,
    ...(layout.headerRepeat ? { headerRepeat: layout.headerRepeat } : {}),
    blank: false,
    sectionOpening: opener,
    variables: {},
    parent: planned.parent,
    face: planned.face,
    side: planned.side,
    ...(flow.pageGeometry === undefined ? {} : { pageGeometry: flow.pageGeometry }),
  }
}

export function makeFixed(
  context: PaginateSequenceContext,
  state: PaginateSequenceState,
  flow: PaginateFlow,
  options: { opener: boolean; rules?: PaginateFlow['parentRules'] | undefined },
): PaginateBookPage {
  const { opener, rules = flow.parentRules } = options
  const templated = flow.kind === 'fixed' && flow.role === 'body'
  const planned = sequenceSelected(context, flow, {
    opening: opener,
    blank: false,
    role: templated ? 'body' : 'fixed',
    pageIndex: state.physicalOffset + state.pages.length + 1,
    rules,
  })
  return {
    kind: state.part,
    number: state.pages.length + 1,
    sequence: state.part,
    flow: flow.id,
    role: templated ? 'body' : 'fixed',
    windows: [],
    notes: [],
    blank: false,
    sectionOpening: opener,
    variables: {},
    parent: planned.parent,
    face: planned.face,
    side: planned.side,
    ...(flow.pageGeometry === undefined ? {} : { pageGeometry: flow.pageGeometry }),
  }
}

export function appendFixed(
  context: PaginateSequenceContext,
  state: PaginateSequenceState,
  flow: PaginateFlow,
  continued: PaginatePageNote[],
): { pending: PaginatePageNote[] } {
  const count = flow.kind === 'fixed' ? flow.pages : 0
  for (let index = 0; index < count; index += 1) {
    state.pages.push(
      makeFixed(context, state, flow, {
        opener: index === 0,
        rules: flow.kind === 'fixed' ? flow.pageParentRules?.[index] : undefined,
      }),
    )
  }
  return { pending: continued }
}

export function paginateFlowing(
  context: PaginateSequenceContext,
  state: PaginateSequenceState,
  flow: Exclude<PaginateFlow, { kind: 'fixed' }>,
  continued: PaginatePageNote[],
): { refusal?: PaginateBookRefusal | undefined; pending: PaginatePageNote[] } {
  const units = unitsOf(flow)
  let index = 0
  let pending = continued
  let opener = true
  while (index < units.length || pending.length > 0) {
    let planned = sequenceSelected(context, flow, {
      opening: opener,
      blank: false,
      role: undefined,
      pageIndex: state.physicalOffset + state.pages.length + 1,
    })
    let height = sequencePageHeight(context, flow, planned.parent)
    const textArea = opener ? `the "${planned.parent}" opener parent's ${String(height)}px text area` : undefined
    let page = context.fillPage({ units, index, pending, textHeight: height, textArea })
    const isOpening = opener && page.placed.length > 0
    if (notesOnlyOpeningPage(page, opener)) {
      planned = sequenceSelected(context, flow, {
        opening: isOpening,
        blank: false,
        role: undefined,
        pageIndex: state.physicalOffset + state.pages.length + 1,
      })
      height = sequencePageHeight(context, flow, planned.parent)
      page = context.fillPage({ units, index, pending, textHeight: height })
    }
    if (page.refusal) return { refusal: page.refusal, pending }
    if (page.done || (page.placed.length === 0 && page.fragments.length === 0)) return { pending }
    state.pages.push(
      makeContent(state, flow, {
        opener: isOpening,
        placed: page.placed,
        fragments: page.fragments,
        spaceBefore: page.spaceBefore,
        availableHeight: height,
        planned,
      }),
    )
    opener = opener && page.placed.length === 0
    index = page.index
    pending = page.pending
  }
  return { pending }
}

export function paginateFlow(
  context: PaginateSequenceContext,
  state: PaginateSequenceState,
  flow: PaginateFlow,
  continued: PaginatePageNote[],
): { refusal?: PaginateBookRefusal | undefined; pending: PaginatePageNote[] } {
  if (flow.kind === 'fixed') return appendFixed(context, state, flow, continued)
  return paginateFlowing(context, state, flow, continued)
}

export function flushNotes(
  context: PaginateSequenceContext,
  state: PaginateSequenceState,
  continued: PaginatePageNote[],
  flow: PaginateFlow,
): { refusal?: PaginateBookRefusal | undefined } {
  let pending = continued
  while (pending.length > 0) {
    const planned = sequenceSelected(context, flow, {
      opening: false,
      blank: false,
      role: 'body',
      pageIndex: state.physicalOffset + state.pages.length + 1,
    })
    const page = context.fillPage({ units: [], index: 0, pending, textHeight: sequencePageHeight(context, flow, planned.parent) })
    if (page.refusal) return { refusal: page.refusal }
    if (page.done || (page.placed.length === 0 && page.fragments.length === 0)) return {}
    state.pages.push(makeContent(state, flow, { opener: false, placed: page.placed, fragments: page.fragments, spaceBefore: 0, planned }))
    pending = page.pending
  }
  return {}
}

export function flushBeforeFixed(
  context: PaginateSequenceContext,
  state: PaginateSequenceState,
  request: { flow: PaginateFlow; previous: PaginateFlow | undefined; continued: PaginatePageNote[] },
): { continued: PaginatePageNote[]; refusal?: PaginateBookRefusal | undefined } {
  const { flow, previous, continued } = request
  if (flow.kind !== 'fixed' || continued.length === 0 || !previous) return { continued }
  const flushed = flushNotes(context, state, continued, previous)
  if (flushed.refusal) return { continued, refusal: flushed.refusal }
  return { continued: [] }
}

export function emitFlow(
  context: PaginateSequenceContext,
  state: PaginateSequenceState,
  request: { flow: PaginateFlow; previous: PaginateFlow | undefined; continued: PaginatePageNote[] },
): { continued: PaginatePageNote[]; refusal?: PaginateBookRefusal | undefined } {
  const { flow } = request
  const held = flushBeforeFixed(context, state, request)
  if (held.refusal) return held
  if (needsOpeningBlank(openingOf(context.input, flow), state.physicalOffset + state.pages.length)) {
    state.pages.push(makeBlank(context, state, flow))
  }
  const result = paginateFlow(context, state, flow, held.continued)
  return result.refusal ? { continued: result.pending, refusal: result.refusal } : { continued: result.pending }
}

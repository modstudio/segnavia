import { lineExtent } from './paginate-extent.ts'
import { measuredExtentFits } from './paginate-measure.ts'
import type { PaginateNote, PaginateNotesOp, PaginatePageNote, PaginateUnit } from './paginate-types.ts'

interface NotesContext {
  payload: PaginateNotesOp
  notesById: Map<string, PaginateNote>
  noteSeries: PaginateNotesOp['geometry']['noteSeries']
  seriesOrder: Map<string, number>
  textHeight: number
}

function orderedNotes(context: NotesContext, fragments: PaginatePageNote[]): PaginatePageNote[] {
  if (!context.noteSeries) return fragments
  return fragments.slice().sort(
    (left, right) =>
      (context.seriesOrder.get(left.series) ?? context.noteSeries?.length ?? 0) -
      (context.seriesOrder.get(right.series) ?? context.noteSeries?.length ?? 0),
  )
}

function noteEnd(context: NotesContext, id: string): number {
  return context.notesById.get(id)?.lines.length ?? 0
}

function fragmentHeight(context: NotesContext, fragment: PaginatePageNote): number {
  const note = context.notesById.get(fragment.id)
  const start = note?.lines[fragment.start]
  const end = note?.lines[fragment.end - 1]
  return start && end ? lineExtent(end).end - lineExtent(start).start : 0
}

function notesSpace(context: NotesContext, fragments: PaginatePageNote[]): number {
  if (fragments.length === 0) return 0
  let height = 0
  let previous: string | undefined
  for (const fragment of context.noteSeries ? orderedNotes(context, fragments) : fragments) {
    if (fragment.series !== previous) {
      height += context.noteSeries?.find(({ name }) => name === fragment.series)?.gap ?? context.payload.geometry.notesGap
    }
    height += fragmentHeight(context, fragment)
    previous = fragment.series
  }
  return height
}

function measureNotes(context: NotesContext, placed: PaginateUnit[], fragments: PaginatePageNote[]): number {
  const payload = context.payload
  if (payload.op === 'continue' || payload.op === 'allocate' || payload.op === 'recompute') {
    return payload.used(placed, fragments)
  }
  return notesSpace(context, fragments)
}

function makeFragment(context: NotesContext, id: string, start: number, end: number): PaginatePageNote {
  return { id, series: context.notesById.get(id)?.series ?? '', whole: start === 0 && end === noteEnd(context, id), start, end }
}

function leftoverFrom(context: NotesContext, fragments: PaginatePageNote[]): PaginatePageNote[] {
  return orderedNotes(
    context,
    fragments.flatMap((fragment) =>
      fragment.end < noteEnd(context, fragment.id)
        ? [makeFragment(context, fragment.id, fragment.end, noteEnd(context, fragment.id))]
        : [],
    ),
  )
}

function takeContinued(
  context: NotesContext,
  continued: PaginatePageNote[],
): { fragments: PaginatePageNote[]; leftover: PaginatePageNote[] } {
  if (continued.length === 0) return { fragments: [], leftover: [] }
  const fragments: PaginatePageNote[] = []
  const leftover: PaginatePageNote[] = []
  let pending = true
  for (const item of orderedNotes(context, continued)) {
    const total = noteEnd(context, item.id)
    if (!pending) {
      leftover.push(item)
      continue
    }
    const whole = makeFragment(context, item.id, item.start, total)
    if (measuredExtentFits(measureNotes(context, [], [...fragments, whole]), context.textHeight)) {
      fragments.push(whole)
      continue
    }
    let end = item.start
    while (
      end < total &&
      measuredExtentFits(measureNotes(context, [], [...fragments, makeFragment(context, item.id, item.start, end + 1)]), context.textHeight)
    ) {
      end += 1
    }
    if (end > item.start) fragments.push(makeFragment(context, item.id, item.start, end))
    if (end < total) leftover.push(makeFragment(context, item.id, end, total))
    pending = false
  }
  return { fragments: orderedNotes(context, fragments), leftover: orderedNotes(context, leftover) }
}

function fitNote(
  context: NotesContext,
  trial: PaginateUnit[],
  fragments: PaginatePageNote[],
  id: string,
): PaginatePageNote | undefined {
  const total = noteEnd(context, id)
  if (total === 0) return undefined
  const whole = makeFragment(context, id, 0, total)
  if (measuredExtentFits(measureNotes(context, trial, [...fragments, whole]), context.textHeight)) return whole
  const minimum = Math.min(2, total)
  if (!measuredExtentFits(measureNotes(context, trial, [...fragments, makeFragment(context, id, 0, minimum)]), context.textHeight)) {
    return undefined
  }
  let end = minimum
  while (
    end < total &&
    measuredExtentFits(measureNotes(context, trial, [...fragments, makeFragment(context, id, 0, end + 1)]), context.textHeight)
  ) {
    end += 1
  }
  return makeFragment(context, id, 0, end)
}

function allocateNotes(
  context: NotesContext,
  placed: PaginateUnit[],
  existing: PaginatePageNote[],
  unit: PaginateUnit,
): PaginatePageNote[] | undefined {
  const trial = [...placed, unit]
  if (!measuredExtentFits(measureNotes(context, trial, existing), context.textHeight)) return undefined
  const fragments = existing.slice()
  for (const id of unit.refs) {
    if (fragments.some((fragment) => fragment.id === id)) continue
    const fragment = fitNote(context, trial, fragments, id)
    if (!fragment) return undefined
    fragments.push(fragment)
  }
  return orderedNotes(context, fragments)
}

function notesFor(context: NotesContext, placed: PaginateUnit[], seed: PaginatePageNote[]): PaginatePageNote[] {
  let fragments = seed
  for (const [offset, unit] of placed.entries()) {
    const allocated = allocateNotes(context, placed.slice(0, offset), fragments, unit)
    if (!allocated) break
    fragments = allocated
  }
  return fragments
}

export function paginateNotes(payload: Extract<PaginateNotesOp, { op: 'space' }>): number
export function paginateNotes(payload: Extract<PaginateNotesOp, { op: 'continue' }>): {
  fragments: PaginatePageNote[]
  leftover: PaginatePageNote[]
}
export function paginateNotes(payload: Extract<PaginateNotesOp, { op: 'allocate' }>): PaginatePageNote[] | undefined
export function paginateNotes(
  payload: Extract<PaginateNotesOp, { op: 'recompute' }> | Extract<PaginateNotesOp, { op: 'leftover' }>,
): PaginatePageNote[]
export function paginateNotes(
  payload: PaginateNotesOp,
): number | PaginatePageNote[] | { fragments: PaginatePageNote[]; leftover: PaginatePageNote[] } | undefined {
  const noteSeries = payload.geometry.noteSeries
  const context: NotesContext = {
    payload,
    notesById: new Map(payload.notes.map((note: PaginateNote) => [note.id, note])),
    noteSeries,
    seriesOrder: new Map(noteSeries?.map((series, index) => [series.name, index])),
    textHeight: payload.geometry.textHeight,
  }
  if (payload.op === 'space') return notesSpace(context, payload.fragments)
  if (payload.op === 'continue') return takeContinued(context, payload.pending)
  if (payload.op === 'allocate') return allocateNotes(context, payload.placed, payload.fragments, payload.unit)
  if (payload.op === 'recompute') return notesFor(context, payload.placed, payload.seed)
  return leftoverFrom(context, payload.fragments)
}

export const PAGINATE_NOTE_FUNCTIONS = [
  orderedNotes,
  noteEnd,
  fragmentHeight,
  notesSpace,
  measureNotes,
  makeFragment,
  leftoverFrom,
  takeContinued,
  fitNote,
  allocateNotes,
  notesFor,
]

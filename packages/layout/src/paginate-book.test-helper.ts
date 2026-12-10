import { BOOK_PARENT_NAMES } from '@segnavia/format'
import type {
  PaginateBlock,
  PaginateBookInput,
  PaginateFlow,
  PaginateNote,
  PaginateNoteSeriesGeometry,
  PaginateWindow,
} from './paginate-types.ts'

export const lineHeight = 10

export function lines(count: number, start = 0, height = lineHeight): { top: number; bottom: number }[] {
  return Array.from({ length: count }, (_, index) => ({ top: start + index * height, bottom: start + (index + 1) * height }))
}

export function block(
  ...args: [
    kind: PaginateBlock['kind'],
    tag: string,
    chapter: number,
    index: number,
    count: number,
    start: number,
    extra?: Partial<Omit<PaginateBlock, 'kind' | 'tag' | 'position' | 'numbered' | 'direction'>>,
  ]
): PaginateBlock {
  const [kind, tag, chapter, index, count, start, extra = {}] = args
  return { kind, tag, position: { chapter, block: index }, lines: lines(count, start), ...extra }
}

export function flow(
  ...args: [id: string, kind: Exclude<PaginateFlow['kind'], 'fixed'>, blocks: PaginateBlock[], title?: string]
): PaginateFlow {
  const [id, kind, blocks] = args
  return { id, kind, blocks }
}

export function note(id: string, count: number, height = lineHeight, series = 'footnote'): PaginateNote {
  return { id, series, lines: lines(count, 0, height) }
}

type InputOverrides = Omit<Partial<PaginateBookInput>, 'geometry' | 'parents'> &
  Pick<PaginateBookInput, 'flows'> & {
    geometry?: { textHeight: number; notesGap: number; noteSeries?: PaginateNoteSeriesGeometry[] | undefined } | undefined
  }

export function input(overrides: InputOverrides): PaginateBookInput {
  const geometry = overrides.geometry ?? { textHeight: 50, notesGap: 10 }
  const rest = { ...overrides }
  Reflect.deleteProperty(rest, 'geometry')
  const area = { width: 100, height: geometry.textHeight }
  return {
    fits: [],
    properties: [],
    variables: [],
    notes: [],
    parents: Object.fromEntries(Object.values(BOOK_PARENT_NAMES).map((name) => [name, area])),
    settings: {
      rectoOpenings: false,
      direction: 'ltr',
      endnotePlacement: 'book',
    },
    ...rest,
    geometry: { notesGap: geometry.notesGap, ...(geometry.noteSeries ? { noteSeries: geometry.noteSeries } : {}) },
  }
}

export function win(...args: [id: string, start: number, end: number, top: number, column?: number, columns?: number]): PaginateWindow {
  const [id, start, end, top, column = 0, columns = 1] = args
  return { flow: id, start, end, top, column, columns }
}

export const settings = {
  rectoOpenings: true as const,
  direction: 'ltr' as const,
  endnotePlacement: 'book' as const,
}

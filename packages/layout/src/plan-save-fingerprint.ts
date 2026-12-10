import { fingerprintValue, type Measurements, type PaginateLine, type PaginateWindow, type PlanPage } from '@segnavia/format'
import type { BookPlanNumbering } from './book-plan-folios.ts'
import { pageBlockRange } from './page-block-range.ts'

export function withoutLineBoxes(measurements: Measurements): object {
  const { fits, properties } = measurements
  const stable = { ...measurements }
  Reflect.deleteProperty(stable, 'fits')
  Reflect.deleteProperty(stable, 'properties')
  Reflect.deleteProperty(stable, 'geometryParents')
  Reflect.deleteProperty(stable, 'pageGeometries')
  return {
    ...stable,
    ...(fits.length > 0 ? { fits } : {}),
    ...(properties.length > 0 ? { properties } : {}),
    flows: measurements.flows.map((sourceFlow) => {
      const flow = { ...sourceFlow }
      Reflect.deleteProperty(flow, 'pageGeometry')
      if (flow.kind === 'fixed') return flow
      return {
        ...flow,
        blocks: flow.blocks.map((sourceBlock) => {
          const block = { ...sourceBlock }
          Reflect.deleteProperty(block, 'lines')
          Reflect.deleteProperty(block, 'variables')
          return block
        }),
      }
    }),
    notes: measurements.notes.map((sourceNote) => {
      const note = { ...sourceNote }
      Reflect.deleteProperty(note, 'lines')
      return note
    }),
  }
}

export function breaksOf(measurements: Measurements): string[] {
  return measurements.flows.flatMap((flow) =>
    flow.kind === 'fixed' ? [] : flow.blocks.flatMap((block) => (block.breakBefore && block.id !== undefined ? [block.id] : [])),
  )
}

export function inputFingerprint(measurements: Measurements, numbering: BookPlanNumbering): string {
  return fingerprintValue({ measurements: withoutLineBoxes(measurements), numbering })
}

export function lineInWindow(line: PaginateLine, window: PaginateWindow): boolean {
  return line.top >= window.start && line.bottom <= window.end
}

export function flowingFlow(
  measurements: Measurements,
  id: string,
): Exclude<Measurements['flows'][number], { kind: 'fixed' }> | undefined {
  const flow = measurements.flows.find((candidate) => candidate.id === id)
  return flow?.kind === 'fixed' ? undefined : flow
}

export function startOf(measurements: Measurements, page: Pick<PlanPage, 'windows'>): PlanPage['start'] {
  return pageBlockRange(measurements.flows, page).first
}

export function consumedLines(
  measurements: Measurements,
  page: Pick<PlanPage, 'windows'>,
): { flow: string; lines: { block: number; line: number; box: PaginateLine }[] }[] {
  return page.windows.map((window) => {
    const flow = flowingFlow(measurements, window.flow)
    return {
      flow: window.flow,
      lines:
        flow?.blocks.flatMap((block, blockIndex) =>
          block.lines.flatMap((line, lineIndex) =>
            lineInWindow(line, window) ? [{ block: blockIndex, line: lineIndex, box: line }] : [],
          ),
        ) ?? [],
    }
  })
}

export function consumedNotes(
  measurements: Measurements,
  page: Pick<PlanPage, 'notes'>,
): { id: string; series: string; start: number; end: number; lines: PaginateLine[] }[] {
  return page.notes.map((fragment) => {
    const note = measurements.notes.find((candidate) => candidate.id === fragment.id)
    return {
      id: fragment.id,
      series: fragment.series,
      start: fragment.start,
      end: fragment.end,
      lines: note?.lines.slice(fragment.start, fragment.end) ?? [],
    }
  })
}

export function flowRemainders(
  measurements: Measurements,
  pages: Pick<PlanPage, 'windows'>[],
  pageIndex: number,
): { flow: string; lines: { block: number; line: number; box: PaginateLine }[] }[] {
  return measurements.flows.flatMap((flow) => {
    if (flow.kind === 'fixed') return []
    const last = pages.reduce(
      (found, page, index) => (page.windows.some((window) => window.flow === flow.id) ? index : found),
      -1,
    )
    if (last !== pageIndex) return []
    const lines = flow.blocks.flatMap((block, blockIndex) =>
      block.lines.flatMap((line, lineIndex) =>
        pages.every((page) => page.windows.every((window) => window.flow !== flow.id || !lineInWindow(line, window)))
          ? [{ block: blockIndex, line: lineIndex, box: line }]
          : [],
      ),
    )
    return [{ flow: flow.id, lines }]
  })
}

export function noteRemainders(
  measurements: Measurements,
  pages: Pick<PlanPage, 'notes'>[],
  pageIndex: number,
): { id: string; lines: { line: number; box: PaginateLine }[] }[] {
  return measurements.notes.flatMap((note) => {
    const last = pages.reduce(
      (found, page, index) => (page.notes.some((fragment) => fragment.id === note.id) ? index : found),
      -1,
    )
    if (last !== pageIndex) return []
    const lines = note.lines.flatMap((line, lineIndex) =>
      pages.every((page) =>
        page.notes.every((fragment) => fragment.id !== note.id || lineIndex < fragment.start || lineIndex >= fragment.end),
      )
        ? [{ line: lineIndex, box: line }]
        : [],
    )
    return [{ id: note.id, lines }]
  })
}

export function pageFingerprint(
  measurements: Measurements,
  page: Pick<PlanPage, 'role' | 'blank' | 'windows' | 'notes' | 'pageGeometry' | 'parent' | 'variables'>,
  pages: Pick<PlanPage, 'windows' | 'notes'>[],
  pageIndex: number,
): string {
  return fingerprintValue({
    ...(page.pageGeometry === undefined
      ? {}
      : {
          pageGeometry: page.pageGeometry,
          paper: measurements.pageGeometries?.[page.pageGeometry],
          parent: measurements.geometryParents?.[page.pageGeometry]?.[page.parent],
        }),
    role: page.role,
    parentName: page.parent,
    blank: page.blank,
    variables: page.variables,
    lines: consumedLines(measurements, page),
    notes: consumedNotes(measurements, page),
    remainder: {
      flows: flowRemainders(measurements, pages, pageIndex),
      notes: noteRemainders(measurements, pages, pageIndex),
    },
  })
}

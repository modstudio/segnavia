import {
  formatNumber,
  type LineNumbers,
  type Measurements,
  numberSystemMaximum,
  type Plan,
  type ResolvedLineNumbers,
} from '@segnavia/format'
import { windowAnchorTop } from './plan-windows.ts'

export interface NumberedLine {
  value: number
  label: string
  top: number
  height: number
  column: number
  columns: number
  side: 'left' | 'right'
}

export interface PageLineNumbers {
  page: number
  lines: NumberedLine[]
}

type NumberWindow = Plan['pages'][number]['windows'][number]

interface CountedPlanLine {
  value: number
  page: number
  window: NumberWindow
  line: { top: number; bottom: number }
  direction: 'ltr' | 'rtl'
  chapter: number
  block: number
}

export type LineKeyedLabelDecision = { id: string; value: number } | { id: string; refusal: string }

function windowLines(
  measurements: Measurements,
  window: NumberWindow,
): { line: { top: number; bottom: number }; direction: 'ltr' | 'rtl'; chapter: number; block: number }[] {
  const flow = measurements.flows.find((candidate) => candidate.id === window.flow)
  if (!flow || !('blocks' in flow)) return []
  return flow.blocks.flatMap((block) =>
    !block.numbered || block.kind !== 'text'
      ? []
      : block.lines
          .filter((line) => line.counted !== false && line.top >= window.start && line.top < window.end)
          .map((line) => ({ line, direction: block.direction, chapter: block.position.chapter, block: block.position.block })),
  )
}

export function numberLinesScript(): string {
  const alias = numberLines.name === 'numberLines' ? '' : `var numberLines=${numberLines.name};`
  return `${windowAnchorTop.toString()}\n${windowLines.toString()}\n${restartLineCounter.toString()}\n` +
    `${appendCountedWindowLines.toString()}\n` +
    `${countedPlanLines.toString()}\n${resolveMarginSide.toString()}\n${numberLabel.toString()}\n` +
    `${emptyPageLineNumbers.toString()}\n${numberLines.toString()}\n${alias}`
}

export function lineKeyedLabelsScript(): string {
  const alias = lineKeyedLabels.name === 'lineKeyedLabels' ? '' : `var lineKeyedLabels=${lineKeyedLabels.name};`
  return `${windowLines.toString()}\n${restartLineCounter.toString()}\n${appendCountedWindowLines.toString()}\n` +
    `${countedPlanLines.toString()}\n` +
    `${lineKeyedLabels.toString()}\n${alias}`
}

export function resolveMarginSide(
  side: LineNumbers['side'],
  page: Pick<Plan['pages'][number], 'side'>,
  direction: 'ltr' | 'rtl',
): 'left' | 'right' {
  if (side === 'outer') return page.side
  if (side === 'inner') return page.side === 'left' ? 'right' : 'left'
  if (side === 'start') return direction === 'ltr' ? 'left' : 'right'
  return direction === 'ltr' ? 'right' : 'left'
}

function numberLabel(value: number, system: ResolvedLineNumbers['system']): string {
  const maximum = numberSystemMaximum(system)
  if (maximum !== undefined && value > maximum) {
    throw new RangeError(
      `settings.lineNumbers value ${String(value)} exceeds the ${system} numbering system maximum of ` +
        `${String(maximum)}; use arabic numbering or restart line numbers by section or page to clear this refusal`,
    )
  }
  return formatNumber(value, system)
}

function restartLineCounter(
  ...args: [
    settings: ResolvedLineNumbers,
    flow: string,
    chapter: number,
    previousFlow: string | undefined,
    previousChapter: number | undefined,
  ]
): boolean {
  const [settings, flow, chapter, previousFlow, previousChapter] = args
  return settings.restart === 'section' && (flow !== previousFlow || chapter !== previousChapter)
}

function appendCountedWindowLines(
  ...args: [
    result: CountedPlanLine[],
    measurements: Measurements,
    window: NumberWindow,
    pageIndex: number,
    settings: ResolvedLineNumbers,
    state: { counter: number; previousFlow: string | undefined; previousChapter: number | undefined },
  ]
): void {
  const [result, measurements, window, pageIndex, settings, state] = args
  for (const held of windowLines(measurements, window)) {
    if (restartLineCounter(settings, window.flow, held.chapter, state.previousFlow, state.previousChapter)) {
      state.counter = settings.start
    }
    result.push({ value: state.counter, page: pageIndex, window, ...held })
    state.counter += 1
    state.previousFlow = window.flow
    state.previousChapter = held.chapter
  }
}

function countedPlanLines(measurements: Measurements, plan: Plan, settings: ResolvedLineNumbers): CountedPlanLine[] {
  const result: CountedPlanLine[] = []
  const state: { counter: number; previousFlow: string | undefined; previousChapter: number | undefined } = {
    counter: settings.start,
    previousFlow: undefined,
    previousChapter: undefined,
  }
  for (const [pageIndex, page] of plan.pages.entries()) {
    if (settings.restart === 'page') state.counter = settings.start
    for (const window of page.windows) {
      appendCountedWindowLines(result, measurements, window, pageIndex, settings, state)
    }
  }
  return result
}

/** Assigns each measured line-note anchor the value of the counted line that contains its start. */
export function lineKeyedLabels(measurements: Measurements, plan: Plan, settings: ResolvedLineNumbers): LineKeyedLabelDecision[] {
  const lines = countedPlanLines(measurements, plan, settings)
  return measurements.flows.flatMap((flow) =>
    (flow.lineNoteAnchors ?? []).map((anchor): LineKeyedLabelDecision => {
      const candidates = lines.filter((held) => held.window.flow === flow.id && held.block === anchor.block)
      const matched =
        candidates.find((held) => Math.abs(anchor.top - held.line.top) <= 0.5) ??
        candidates.find((held) => anchor.top >= held.line.top && anchor.top < held.line.bottom)
      if (matched) return { id: anchor.id, value: matched.value }
      return {
        id: anchor.id,
        refusal: `line-keyed note ${anchor.id} starts on a line that line numbering does not count; ` +
          'move its lemma to a counted text line or remove line keying to clear this refusal',
      }
    }),
  )
}

function emptyPageLineNumbers(page: number): PageLineNumbers {
  return { page, lines: [] }
}

export function numberLines(measurements: Measurements, plan: Plan, settings: ResolvedLineNumbers): readonly PageLineNumbers[] {
  const result = plan.pages.map((_page, page) => emptyPageLineNumbers(page))
  for (const { value, page: pageIndex, window, line, direction } of countedPlanLines(measurements, plan, settings)) {
    if (value % settings.interval !== 0) continue
    const page = plan.pages[pageIndex]
    if (!page) continue
    result[pageIndex]?.lines.push({
      value,
      label: numberLabel(value, settings.system),
      top: windowAnchorTop(window, line.top),
      height: line.bottom - line.top,
      column: window.column,
      columns: window.columns,
      side: resolveMarginSide(settings.side, page, direction),
    })
  }
  return result
}

import { fingerprintValue, type Measurements, PLAN_VERSION, type PlanPage, type Plan as SavedPlan } from '@segnavia/format'
import type { BookPlanNumbering } from './book-plan-folios.ts'
import { pageBlockRange } from './page-block-range.ts'
import type { PaginateUnit } from './paginate-types.ts'
import { resolveVariablesAcrossPages } from './paginate-variables.ts'
import type { BookPlan } from './plan-book.ts'
import {
  breaksOf,
  consumedLines,
  consumedNotes,
  flowingFlow,
  flowRemainders,
  inputFingerprint,
  lineInWindow,
  noteRemainders,
  pageFingerprint,
  startOf,
  withoutLineBoxes,
} from './plan-save-fingerprint.ts'
import { blockName, fieldRefusal, firstDifferingVariable, noteRefusal, pageRefusal, variableRefusal } from './plan-save-refusals.ts'

export type ReplayPlanResult = { ok: true; plan: BookPlan } | { ok: false; page: number; refusal: string }

export interface PlanSlice {
  first: number
  last: number
}

function validatePageGeometry(measurements: Measurements, page: PlanPage, pageNumber: number): ReplayPlanResult | undefined {
  const flow = measurements.flows.find((candidate) => candidate.id === page.flow)
  const actual = flow?.pageGeometry
  if (actual !== page.pageGeometry) {
    return {
      ok: false,
      page: pageNumber,
      refusal:
        `page ${String(pageNumber)} no longer matches the plan: page geometry ` +
        `${JSON.stringify(page.pageGeometry)} became ${JSON.stringify(actual)}; compute a new plan to clear this refusal`,
    }
  }
  return undefined
}

function savedPage(measurements: Measurements, pages: BookPlan['pages'], page: BookPlan['pages'][number], pageIndex: number): PlanPage {
  const start = startOf(measurements, page)
  return { ...page, ...(start === undefined ? {} : { start }), fingerprint: pageFingerprint(measurements, page, pages, pageIndex) }
}

function savePlanWithVersion(
  measurements: Measurements,
  plan: BookPlan,
  numbering: BookPlanNumbering,
  version: typeof PLAN_VERSION,
): SavedPlan {
  return {
    version,
    fingerprint: inputFingerprint(measurements, numbering),
    breaks: breaksOf(measurements),
    pages: plan.pages.map((page, pageIndex) => savedPage(measurements, plan.pages, page, pageIndex)),
    folios: plan.folios,
    folioPrints: plan.folioPrints,
    numberingTotals: plan.numberingTotals,
    total: plan.total,
    documentFolios: plan.documentFolios,
    documentTotal: plan.documentTotal,
    recordTotals: plan.recordTotals,
    records: plan.records,
  }
}

export function savePlan(measurements: Measurements, plan: BookPlan, numbering: BookPlanNumbering): SavedPlan {
  return savePlanWithVersion(measurements, plan, numbering, PLAN_VERSION)
}

// The composer selects a page's content by its flow, so a saved page may name only a measured flow.
function validateFlow(measurements: Measurements, page: PlanPage, pageNumber: number): ReplayPlanResult | undefined {
  if (!measurements.flows.some((flow) => flow.id === page.flow))
    return fieldRefusal(pageNumber, 'flow', `names missing flow ${JSON.stringify(page.flow)}`)
  return undefined
}

function validateStart(measurements: Measurements, page: PlanPage, pageNumber: number): ReplayPlanResult | undefined {
  const first = page.windows[0]
  if (!first)
    return page.start === undefined ? undefined : fieldRefusal(pageNumber, 'start', 'must be absent when the page has no flowing window')
  const flow = measurements.flows.find((candidate) => candidate.id === page.start?.flow)
  if (!page.start) return fieldRefusal(pageNumber, 'start', 'could not establish the page beginning')
  if (!flow || flow.kind === 'fixed')
    return fieldRefusal(pageNumber, 'start.flow', `names missing or non-flowing flow ${JSON.stringify(page.start.flow)}`)
  const block = flow.blocks[page.start.block]
  if (!block) return fieldRefusal(pageNumber, 'start.block', `is outside flow ${JSON.stringify(flow.id)}`)
  if (!block.lines[page.start.line])
    return fieldRefusal(
      pageNumber,
      'start.line',
      `is outside block ${JSON.stringify(block.id ?? `${flow.id}:${String(page.start.block)}`)}`,
    )
  if (page.start.id !== block.id)
    return fieldRefusal(
      pageNumber,
      'start.id',
      `does not match block ${JSON.stringify(block.id ?? `${flow.id}:${String(page.start.block)}`)}`,
    )
  const actual = startOf(measurements, page)
  if (
    actual?.flow !== page.start.flow ||
    actual.block !== page.start.block ||
    actual.line !== page.start.line ||
    actual.id !== page.start.id
  ) {
    return pageRefusal(pageNumber, blockName(measurements, page.start))
  }
  return undefined
}

function validateWindows(measurements: Measurements, page: PlanPage, pageNumber: number): ReplayPlanResult | undefined {
  for (const [index, window] of page.windows.entries()) {
    const flow = flowingFlow(measurements, window.flow)
    if (!flow) {
      return fieldRefusal(pageNumber, `windows.${String(index)}.flow`, `names missing or non-flowing flow ${JSON.stringify(window.flow)}`)
    }
    if (consumedLines(measurements, { windows: [window] })[0]?.lines.length === 0) {
      return fieldRefusal(pageNumber, `windows.${String(index)}`, `is outside flow ${JSON.stringify(window.flow)} line boxes`)
    }
  }
  return undefined
}

function validateNotes(measurements: Measurements, page: PlanPage, pageNumber: number): ReplayPlanResult | undefined {
  for (const [index, fragment] of page.notes.entries()) {
    const note = measurements.notes.find((candidate) => candidate.id === fragment.id)
    if (!note || fragment.start > fragment.end || fragment.end > note.lines.length) {
      return fieldRefusal(pageNumber, `notes.${String(index)}`, `is outside note ${JSON.stringify(fragment.id)} line boxes`)
    }
  }
  return undefined
}

function fingerprintRefusal(
  measurements: Measurements,
  saved: SavedPlan,
  page: PlanPage,
  location: { pageNumber: number; pageIndex: number },
): ReplayPlanResult {
  const { pageNumber, pageIndex } = location
  const note = noteRemainders(measurements, saved.pages, pageIndex).find((remainder) => remainder.lines.length > 0)
  if (note) return noteRefusal(pageNumber, note.id)
  const remainder = flowRemainders(measurements, saved.pages, pageIndex).flatMap((flow) =>
    flow.lines.map((line) => ({ flow: flow.flow, block: line.block })),
  )[0]
  const flow = flowingFlow(measurements, remainder?.flow ?? '')
  const name =
    flow?.blocks[remainder?.block ?? -1]?.id ??
    (remainder ? `${remainder.flow} block ${String(remainder.block)}` : page.start ? blockName(measurements, page.start) : page.flow)
  return pageRefusal(pageNumber, name)
}

function pageUnits(measurements: Measurements, page: PlanPage): PaginateUnit[] {
  if (page.blank) return []
  const placed: PaginateUnit[] = []
  for (const window of page.windows) {
    const flow = flowingFlow(measurements, window.flow)
    if (!flow) continue
    for (const block of flow.blocks) {
      block.lines.forEach((line, lineIndex) => {
        if (lineInWindow(line, window))
          placed.push({ flowId: flow.id, block, index: lineIndex, top: line.top, bottom: line.bottom, refs: [] })
      })
    }
  }
  return placed
}

function textVariablesForReplay(measurements: Measurements, pages: PlanPage[]): Record<string, string>[] {
  const declarations = measurements.variables.filter((variable) => variable.kind === 'text')
  const textVariables = resolveVariablesAcrossPages(pages, (page) => pageUnits(measurements, page), declarations)
  return pages.map((page, index) => {
    const declarationNames = new Set(declarations.map((declaration) => declaration.name))
    const variables = Object.fromEntries(Object.entries(page.variables).filter(([name]) => !declarationNames.has(name)))
    for (const declaration of declarations) {
      const value = textVariables[index]?.[declaration.name]
      if (value) variables[declaration.name] = value
    }
    return variables
  })
}

function replayPlanWithVersion(
  measurements: Measurements,
  saved: SavedPlan,
  numbering: BookPlanNumbering,
  version: typeof PLAN_VERSION,
): ReplayPlanResult {
  if (
    saved.fingerprint !== inputFingerprint(measurements, numbering) ||
    fingerprintValue(saved.breaks) !== fingerprintValue(breaksOf(measurements))
  ) {
    return {
      ok: false,
      page: 1,
      refusal: "the plan's inputs changed (settings, geometry, breaks or block order); compute a new plan to clear this refusal",
    }
  }
  const actualVariables = textVariablesForReplay(measurements, saved.pages)
  for (const [index, page] of saved.pages.entries()) {
    const pageNumber = index + 1
    const invalid =
      validateFlow(measurements, page, pageNumber) ??
      validatePageGeometry(measurements, page, pageNumber) ??
      validateStart(measurements, page, pageNumber) ??
      validateWindows(measurements, page, pageNumber) ??
      validateNotes(measurements, page, pageNumber)
    if (invalid) return invalid
    const actual = actualVariables[index] ?? {}
    if (page.fingerprint !== pageFingerprint(measurements, { ...page, variables: actual }, saved.pages, index)) {
      const variable = firstDifferingVariable(page.variables, actual)
      if (variable && page.fingerprint === pageFingerprint(measurements, page, saved.pages, index))
        return variableRefusal(pageNumber, variable)
      return fingerprintRefusal(measurements, saved, page, { pageNumber, pageIndex: index })
    }
  }
  return {
    ok: true,
    plan: {
      version,
      pages: saved.pages,
      folios: saved.folios,
      folioPrints: saved.folioPrints,
      numberingTotals: saved.numberingTotals,
      total: saved.total,
      documentFolios: saved.documentFolios,
      documentTotal: saved.documentTotal,
      recordTotals: saved.recordTotals,
      records: saved.records,
    },
  }
}

function replayPlanSliceWithVersion(
  measurements: Measurements,
  saved: SavedPlan,
  slice: PlanSlice,
  version: typeof PLAN_VERSION,
): ReplayPlanResult {
  for (let index = slice.first - 1; index < slice.last; index += 1) {
    const page = saved.pages[index]
    const pageNumber = index + 1
    if (!page) return fieldRefusal(pageNumber, 'page', 'is outside the saved plan')
    const invalid =
      validateFlow(measurements, page, pageNumber) ??
      validatePageGeometry(measurements, page, pageNumber) ??
      validateStart(measurements, page, pageNumber) ??
      validateWindows(measurements, page, pageNumber) ??
      validateNotes(measurements, page, pageNumber)
    if (invalid) return invalid
    if (page.fingerprint !== pageFingerprint(measurements, page, saved.pages, index))
      return fingerprintRefusal(measurements, saved, page, { pageNumber, pageIndex: index })
  }
  return {
    ok: true,
    plan: {
      version,
      pages: saved.pages,
      folios: saved.folios,
      folioPrints: saved.folioPrints,
      numberingTotals: saved.numberingTotals,
      total: saved.total,
      documentFolios: saved.documentFolios,
      documentTotal: saved.documentTotal,
      recordTotals: saved.recordTotals,
      records: saved.records,
    },
  }
}

export function replayPlan(measurements: Measurements, saved: SavedPlan, numbering: BookPlanNumbering): ReplayPlanResult {
  return replayPlanWithVersion(measurements, saved, numbering, PLAN_VERSION)
}

export function replayPlanSlice(measurements: Measurements, saved: SavedPlan, slice: PlanSlice): ReplayPlanResult {
  return replayPlanSliceWithVersion(measurements, saved, slice, PLAN_VERSION)
}

export function savedPlanScript(): string {
  const functions = [
    withoutLineBoxes,
    breaksOf,
    inputFingerprint,
    flowingFlow,
    lineInWindow,
    pageBlockRange,
    startOf,
    consumedLines,
    consumedNotes,
    pageFingerprint,
    savedPage,
    savePlanWithVersion,
    blockName,
    pageRefusal,
    fieldRefusal,
    noteRefusal,
    variableRefusal,
    firstDifferingVariable,
    flowRemainders,
    noteRemainders,
    validateFlow,
    validatePageGeometry,
    validateStart,
    validateWindows,
    validateNotes,
    fingerprintRefusal,
    pageUnits,
    textVariablesForReplay,
    replayPlanWithVersion,
    replayPlanSliceWithVersion,
  ]
  return `${functions.map((fn) => fn.toString()).join('\n')}
var lineInWindow=${lineInWindow.name};
var pageBlockRange=${pageBlockRange.name};
var savePlanImplementation=${savePlanWithVersion.name};
var savePlan=function(measurements,plan,numbering){return savePlanImplementation(measurements,plan,numbering,${String(PLAN_VERSION)});};
var replayPlanImplementation=${replayPlanWithVersion.name};
var replayPlan=function(measurements,saved,numbering){return replayPlanImplementation(
  measurements,saved,numbering,${String(PLAN_VERSION)}
);};
var replayPlanSliceImplementation=${replayPlanSliceWithVersion.name};
var replayPlanSlice=function(measurements,saved,slice){return replayPlanSliceImplementation(
  measurements,saved,slice,${String(PLAN_VERSION)}
);};`
}

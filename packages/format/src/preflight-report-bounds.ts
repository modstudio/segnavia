import type { PreflightRegion } from './fill.ts'
import { FIT_STRATEGIES } from './fit.ts'
import type { PreflightEntry, PreflightLocation } from './preflight.ts'
import { coverageIncompleteEntries } from './preflight-messages.ts'
import { PREFLIGHT_CHECKS, type PreflightCheck, type PreflightProfile } from './preflight-profile.ts'

export type PreflightIssue = PreflightEntry & { readonly id: string; readonly severity: 'warning' | 'error' }
export interface PreflightPageFacts {
  readonly folio: string
  readonly first?: string
  readonly last?: string
}
export interface PreflightFit {
  readonly subject: string
  readonly group?: string
  readonly values: Readonly<Record<string, string>>
}
export interface PreflightFacts {
  readonly pageCount: number
  readonly pages: readonly PreflightPageFacts[]
  readonly fits: readonly PreflightFit[]
  readonly regions: readonly PreflightRegion[]
}
export interface PreflightCountCoverage {
  readonly measured: number
  readonly total: number
}
export interface PreflightCoverage extends PreflightCountCoverage {
  readonly slots: PreflightCountCoverage
}
export type PreflightCoverageUnit = 'page' | 'slide'
export interface PreflightReport {
  readonly status: 'clean' | 'warnings' | 'errors'
  readonly issues: readonly PreflightIssue[]
  readonly omitted: Readonly<Partial<Record<PreflightCheck, number>>>
  readonly facts: PreflightFacts
  readonly coverage: PreflightCoverage
}

export const PREFLIGHT_ISSUES_PER_CHECK = 64
export const PREFLIGHT_SUBJECT_LIMIT = 256
export const PREFLIGHT_MESSAGE_LIMIT = 1024
export const PREFLIGHT_FOLIO_LIMIT = 32
export const PREFLIGHT_BLOCK_LIMIT = 256
export const PREFLIGHT_PAGES_LIMIT = 10_000
export const PREFLIGHT_FITS_LIMIT = 256
export const PREFLIGHT_FIT_GROUP_LIMIT = 256
export const PREFLIGHT_FIT_SIZE_LIMIT = 64
export const PREFLIGHT_FIT_VALUES_LIMIT = FIT_STRATEGIES.length
export const [PREFLIGHT_REGIONS_LIMIT, PREFLIGHT_DROPPED_IDS_LIMIT, PREFLIGHT_REGION_FIELD_LIMIT] = [256, 50, 10_000] as const
export const PREFLIGHT_SLOTS_LIMIT = 10_000

interface PreflightBounds {
  readonly checks: readonly PreflightCheck[]
  readonly issuesPerCheck: number
  readonly subject: number
  readonly message: number
  readonly folio: number
  readonly block: number
  readonly pages: number
  readonly fits: number
  readonly fitGroup: number
  readonly fitSize: number
  readonly fitValues: number
  readonly regions?: number
  readonly droppedIds?: number
  readonly regionCount?: number
  readonly regionId?: number
  readonly slots?: number
}

interface BoundPreflightOptions {
  readonly unit?: PreflightCoverageUnit
  readonly bounds?: PreflightBounds
}

interface BoundContext {
  limits: PreflightBounds
  profile: PreflightProfile
}

const preflightBoundsRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
const preflightBoundsIsNonnegativeInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
const preflightBoundsText = (value: unknown, limit: number): string | undefined =>
  typeof value === 'string' ? value.slice(0, limit) : undefined

function preflightBoundsDefault(): PreflightBounds {
  return {
    checks: PREFLIGHT_CHECKS,
    issuesPerCheck: PREFLIGHT_ISSUES_PER_CHECK,
    subject: PREFLIGHT_SUBJECT_LIMIT,
    message: PREFLIGHT_MESSAGE_LIMIT,
    folio: PREFLIGHT_FOLIO_LIMIT,
    block: PREFLIGHT_BLOCK_LIMIT,
    pages: PREFLIGHT_PAGES_LIMIT,
    fits: PREFLIGHT_FITS_LIMIT,
    fitGroup: PREFLIGHT_FIT_GROUP_LIMIT,
    fitSize: PREFLIGHT_FIT_SIZE_LIMIT,
    fitValues: PREFLIGHT_FIT_VALUES_LIMIT,
    regions: PREFLIGHT_REGIONS_LIMIT,
    droppedIds: PREFLIGHT_DROPPED_IDS_LIMIT,
    regionCount: PREFLIGHT_REGION_FIELD_LIMIT,
    regionId: PREFLIGHT_SUBJECT_LIMIT,
    slots: PREFLIGHT_SLOTS_LIMIT,
  }
}

function preflightBoundsLocation(value: unknown, limits: PreflightBounds): PreflightLocation | undefined {
  if (!preflightRecord(value)) return undefined
  const folio = boundedText(value['folio'], limits.folio)
  const block = boundedText(value['block'], limits.block)
  return folio === undefined && block === undefined
    ? undefined
    : { ...(folio === undefined ? {} : { folio }), ...(block === undefined ? {} : { block }) }
}

function preflightBoundsEntry(value: unknown, order: number, context: BoundContext): (PreflightIssue & { order: number }) | undefined {
  if (!preflightRecord(value)) return undefined
  const { limits, profile } = context
  const check = limits.checks.find((candidate) => candidate === value['check'])
  if (check === undefined) return undefined
  const severity = profile[check]
  if (severity === 'off') return undefined
  const subject = boundedText(value['subject'], limits.subject)
  const message = boundedText(value['message'], limits.message)
  if (subject === undefined || message === undefined) return undefined
  const location = boundedLocation(value['location'], limits)
  return { check, subject, message, id: `${check}:${subject}`, severity, ...(location ? { location } : {}), order }
}

function preflightBoundsRegion(held: unknown, limits: PreflightBounds): PreflightRegion[] {
  if (!preflightRecord(held)) return []
  const boundedCount = (value: unknown): number | undefined =>
    isNonnegativeInteger(value) ? Math.min(value, limits.regionCount ?? PREFLIGHT_REGION_FIELD_LIMIT) : undefined
  const subject = boundedText(held['subject'], limits.regionId ?? PREFLIGHT_SUBJECT_LIMIT)
  if (subject === undefined) return []
  const fillCount = boundedCount(held['fillCount'])
  const droppedPages = boundedCount(held['droppedPages'])
  const droppedBlocks = boundedCount(held['droppedBlocks'])
  const droppedTotal = boundedCount(held['droppedTotal'])
  const droppedIds = Array.isArray(held['droppedIds'])
    ? held['droppedIds']
        .slice(0, limits.droppedIds ?? PREFLIGHT_DROPPED_IDS_LIMIT)
        .flatMap((id) => (typeof id === 'string' ? [id.slice(0, limits.regionId ?? PREFLIGHT_SUBJECT_LIMIT)] : []))
    : undefined
  return [
    {
      subject,
      ...(fillCount === undefined ? {} : { fillCount }),
      ...(droppedPages === undefined ? {} : { droppedPages }),
      ...(droppedBlocks === undefined ? {} : { droppedBlocks }),
      ...(droppedIds === undefined ? {} : { droppedIds }),
      ...(droppedTotal === undefined ? {} : { droppedTotal }),
    },
  ]
}

function preflightBoundsPages(source: unknown[], limits: PreflightBounds): PreflightPageFacts[] {
  return source.slice(0, limits.pages).flatMap((held): PreflightPageFacts[] => {
    if (!preflightRecord(held)) return []
    const folio = boundedText(held['folio'], limits.folio)
    if (folio === undefined) return []
    const first = boundedText(held['first'], limits.block)
    const last = boundedText(held['last'], limits.block)
    return [{ folio, ...(first === undefined ? {} : { first }), ...(last === undefined ? {} : { last }) }]
  })
}

function preflightBoundsFits(source: unknown[], limits: PreflightBounds): PreflightFit[] {
  return source.slice(0, limits.fits).flatMap((held): PreflightFit[] => {
    if (!preflightRecord(held)) return []
    const subject = boundedText(held['subject'], limits.fitGroup)
    const group = boundedText(held['group'], limits.fitGroup)
    const fitValues = held['values']
    if (subject === undefined || !preflightRecord(fitValues)) return []
    const values = Object.fromEntries(
      Object.entries(fitValues)
        .slice(0, limits.fitValues)
        .flatMap(([strategy, value]) => {
          const bounded = boundedText(value, limits.fitSize)
          return bounded === undefined ? [] : [[strategy.slice(0, limits.fitGroup), bounded]]
        }),
    )
    return [{ subject, ...(group === undefined ? {} : { group }), values }]
  })
}

function preflightBoundsFacts(value: unknown, limits: PreflightBounds): PreflightFacts {
  if (!preflightRecord(value)) return { pageCount: 0, pages: [], fits: [], regions: [] }
  const pageCount = value['pageCount']
  const sourcePages = value['pages']
  const sourceFits = value['fits']
  if (!isNonnegativeInteger(pageCount) || !Array.isArray(sourcePages) || !Array.isArray(sourceFits))
    return { pageCount: 0, pages: [], fits: [], regions: [] }
  const sourceRegions = value['regions']
  const regions = (Array.isArray(sourceRegions) ? sourceRegions : [])
    .slice(0, limits.regions ?? PREFLIGHT_REGIONS_LIMIT)
    .flatMap((held) => boundedRegion(held, limits))
  return {
    pageCount: Math.min(pageCount, limits.pages),
    pages: boundedPages(sourcePages, limits),
    fits: boundedFits(sourceFits, limits),
    regions,
  }
}

function preflightBoundsCountCoverage(value: unknown, limit: number): PreflightCountCoverage | undefined {
  if (!preflightRecord(value)) return { measured: 0, total: 0 }
  const inputMeasured = value['measured']
  const inputTotal = value['total']
  if (!isNonnegativeInteger(inputMeasured) || !isNonnegativeInteger(inputTotal)) return undefined
  const total = Math.min(inputTotal, limit)
  let measured = Math.min(inputMeasured, total)
  if (inputMeasured < inputTotal && measured === total && total > 0) measured = total - 1
  return { measured, total }
}

function preflightBoundsCoverage(value: unknown, facts: PreflightFacts, limits: PreflightBounds): PreflightCoverage {
  const slotCoverage = (held: unknown): PreflightCountCoverage =>
    countCoverage(held, limits.slots ?? PREFLIGHT_SLOTS_LIMIT) ?? { measured: 0, total: 0 }
  if (!preflightRecord(value)) return { measured: facts.pageCount, total: facts.pageCount, slots: { measured: 0, total: 0 } }
  const pageCoverage = countCoverage(value, limits.pages)
  if (!pageCoverage) return { measured: facts.pageCount, total: facts.pageCount, slots: slotCoverage(value['slots']) }
  return { ...pageCoverage, slots: slotCoverage(value['slots']) }
}

function preflightBoundsInitialOmitted(value: unknown, limits: PreflightBounds): Partial<Record<PreflightCheck, number>> {
  const omitted: Partial<Record<PreflightCheck, number>> = {}
  if (!preflightRecord(value)) return omitted
  for (const check of limits.checks) {
    const count = value[check]
    if (isNonnegativeInteger(count)) omitted[check] = Math.min(count, 10_000)
  }
  return omitted
}

interface IssueCollection {
  entries: readonly unknown[]
  coverage: PreflightCoverage
  unit: PreflightCoverageUnit
  context: BoundContext
  omitted: Partial<Record<PreflightCheck, number>>
}

function preflightBoundsCollectIssues({ entries, coverage, unit, context, omitted }: IssueCollection): PreflightIssue[] {
  const counts: Partial<Record<PreflightCheck, number>> = {}
  const issues: (PreflightIssue & { order: number })[] = []
  const ids = new Set<string>()
  const addIssue = (value: unknown, order: number): void => {
    const issue = boundedEntry(value, order, context)
    if (!issue || ids.has(issue.id)) return
    ids.add(issue.id)
    counts[issue.check] = (counts[issue.check] ?? 0) + 1
    if ((counts[issue.check] ?? 0) > context.limits.issuesPerCheck) {
      omitted[issue.check] = Math.min((omitted[issue.check] ?? 0) + 1, 10_000)
      return
    }
    issues.push(issue)
  }
  const scanLimit = context.limits.issuesPerCheck * context.limits.checks.length * 4
  entries.slice(0, scanLimit).forEach((entry, order) => {
    if (!(preflightRecord(entry) && entry['check'] === 'coverage-incomplete')) addIssue(entry, order)
  })
  coverageIncompleteEntries(coverage, unit).forEach((entry, index) => {
    addIssue(entry, entries.length + index)
  })
  issues.sort((a, b) => {
    const severity = Number(b.severity === 'error') - Number(a.severity === 'error')
    if (severity) return severity
    const check = context.limits.checks.indexOf(a.check) - context.limits.checks.indexOf(b.check)
    return check || a.order - b.order
  })
  return issues.map((issue) => ({
    check: issue.check,
    subject: issue.subject,
    message: issue.message,
    ...(issue.location === undefined ? {} : { location: issue.location }),
    id: issue.id,
    severity: issue.severity,
  }))
}

export function boundPreflightReport(
  input: { readonly entries: unknown; readonly facts: unknown; readonly omitted?: unknown; readonly coverage?: unknown },
  profile: PreflightProfile,
  options: BoundPreflightOptions = {},
): PreflightReport {
  const limits = options.bounds ?? defaultBounds()
  const context = { limits, profile }
  const entries: readonly unknown[] = Array.isArray(input.entries) ? input.entries : []
  const facts = boundedFacts(input.facts, limits)
  const coverage = boundedCoverage(input.coverage, facts, limits)
  const omitted = initialOmitted(input.omitted, limits)
  const issues = collectIssues({ entries, coverage, unit: options.unit ?? 'page', context, omitted })
  const status = issues.some((issue) => issue.severity === 'error') ? 'errors' : issues.length ? 'warnings' : 'clean'
  return { status, issues, omitted, facts, coverage }
}

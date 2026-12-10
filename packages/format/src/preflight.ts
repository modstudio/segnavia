import type { PreflightRegion } from './fill.ts'
import { FIT_STRATEGIES } from './fit.ts'
import type { FontFailure } from './fonts.ts'
import { coverageIncompleteEntries } from './preflight-messages.ts'
import { PREFLIGHT_CHECKS, type PreflightCheck, type PreflightProfile } from './preflight-profile.ts'
import type { SlotFitState } from './slots.ts'

export {
  coverageIncompleteEntries,
  coverageIncompleteMessage,
  cssVarInvalidMessage,
  hjViolationMessage,
  preflightRefusal,
  slotCoverageIncompleteMessage,
} from './preflight-messages.ts'
export {
  PREFLIGHT_CHECKS,
  PREFLIGHT_PRESETS,
  type PreflightCheck,
  type PreflightPreset,
  type PreflightProfile,
  PreflightProfileInput,
  type PreflightSeverity,
  preflightEnabled,
  regionOverflowRefusalEnabled,
  resolvePreflightProfile,
} from './preflight-profile.ts'

export interface PreflightLocation {
  readonly folio?: string | undefined
  readonly block?: string | undefined
}

export interface PreflightEntry {
  readonly check: PreflightCheck
  readonly subject: string
  readonly message: string
  readonly location?: PreflightLocation | undefined
}

export function isMeasuredSlotFit(state: unknown): state is Exclude<SlotFitState, 'unmeasured'> {
  return state === 'fit' || state === 'shrunk' || state === 'overflowed'
}

export function slotFitCoverage(slots: Readonly<Record<string, unknown>>, markedKeys: Iterable<string>): PreflightCountCoverage {
  const keys = new Set(markedKeys)
  return {
    measured: [...keys].filter((key) => Object.hasOwn(slots, key) && isMeasuredSlotFit(slots[key])).length,
    total: keys.size,
  }
}

export function unmeasuredSlotsRefusalMessage(keys: readonly string[]): string {
  return `Output was refused because overflow could not be measured for slots: ${keys.map((key) => `"${key}"`).join(', ')}. Ensure each filled slot frame becomes ready before the output deadline, or change the slot's overflow from 'refuse'.`
}

export function appendSlotOversetEntries(
  slots: Record<string, string>,
  entries: PreflightEntry[],
  options: { readonly location?: PreflightLocation | undefined; readonly refuseKeys?: ReadonlySet<string> | undefined } = {},
): void {
  const refuseKeys = options.refuseKeys ?? new Set<string>()
  for (const [key, state] of Object.entries(slots)) {
    if (
      (state !== 'overflowed' && (state !== 'unmeasured' || !refuseKeys.has(key))) ||
      entries.some((entry) => entry.check === 'slot-overset' && entry.subject === key)
    ) {
      continue
    }
    entries.push({
      check: 'slot-overset',
      subject: key,
      message:
        state === 'unmeasured'
          ? unmeasuredSlotsRefusalMessage([key])
          : `Slot ${key} is overset; shorten its value or enlarge the slot to clear it.`,
      ...(options.location === undefined ? {} : { location: options.location }),
    })
  }
}

export function fontMissingEntries(failures: readonly FontFailure[], location?: PreflightLocation): PreflightEntry[] {
  const seen = new Set<string>()
  return failures.flatMap((failure) => {
    const weight = Array.isArray(failure.weight) ? failure.weight.join('–') : failure.weight
    const details = [weight === undefined ? undefined : `weight ${weight}`, failure.style, failure.unicodeRange].filter(Boolean)
    const subject = details.length === 0 ? failure.family : `${failure.family} (${details.join(', ')})`
    if (seen.has(subject)) return []
    seen.add(subject)
    const message =
      failure.reason === 'unsupplied'
        ? `Font face ${subject} was not supplied; supply that face to clear it.`
        : `Font face ${subject} did not load in the frame; supply a face file the browser can load to clear it.`
    return [{ check: 'font-missing', subject, message, ...(location === undefined ? {} : { location }) }]
  })
}

export type PreflightIssue = PreflightEntry & { readonly id: string; readonly severity: 'warning' | 'error' }
export interface PreflightPageFacts {
  readonly folio: string
  readonly first?: string | undefined
  readonly last?: string | undefined
}
export interface PreflightFit {
  readonly subject: string
  readonly group?: string | undefined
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
export const PREFLIGHT_REGIONS_LIMIT = 256
export const PREFLIGHT_DROPPED_IDS_LIMIT = 50
export const PREFLIGHT_REGION_FIELD_LIMIT = 10_000
export const PREFLIGHT_SLOTS_LIMIT = 10_000
export function boundPreflightReport(
  input: {
    readonly entries: unknown
    readonly facts: unknown
    readonly omitted?: unknown | undefined
    readonly coverage?: unknown | undefined
  },
  profile: PreflightProfile,
  options: {
    readonly unit?: PreflightCoverageUnit | undefined
    readonly bounds?:
      | {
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
          readonly regions?: number | undefined
          readonly droppedIds?: number | undefined
          readonly regionCount?: number | undefined
          readonly regionId?: number | undefined
          readonly slots?: number | undefined
        }
      | undefined
  } = {},
): PreflightReport {
  const isCoverageIncompleteEntry = (value: unknown): boolean =>
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    (value as { check?: unknown | undefined }).check === 'coverage-incomplete'
  const limits =
    options.bounds ??
    ({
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
    } as const)
  const boundedPreflightText = (value: unknown, limit: number): string | undefined =>
    typeof value === 'string' ? value.slice(0, limit) : undefined
  const boundedPreflightLocation = (value: unknown): PreflightLocation | undefined => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
    const source = value as { folio?: unknown | undefined; block?: unknown | undefined }
    const folio = boundedPreflightText(source.folio, limits.folio)
    const block = boundedPreflightText(source.block, limits.block)
    return folio === undefined && block === undefined
      ? undefined
      : { ...(folio === undefined ? {} : { folio }), ...(block === undefined ? {} : { block }) }
  }
  const boundedPreflightEntry = (value: unknown, order: number): (PreflightIssue & { order: number }) | undefined => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
    const source = value as {
      check?: unknown | undefined
      subject?: unknown | undefined
      message?: unknown | undefined
      location?: unknown | undefined
    }
    if (typeof source.check !== 'string' || !(limits.checks as readonly string[]).includes(source.check)) return undefined
    const check = source.check as PreflightCheck
    const severity = profile[check]
    if (severity === 'off') return undefined
    const subject = boundedPreflightText(source.subject, limits.subject)
    const message = boundedPreflightText(source.message, limits.message)
    if (subject === undefined || message === undefined) return undefined
    const location = boundedPreflightLocation(source.location)
    return { check, subject, message, id: `${check}:${subject}`, severity, ...(location ? { location } : {}), order }
  }
  const boundedRegionCount = (held: unknown): number | undefined =>
    Number.isSafeInteger(held) && (held as number) >= 0
      ? Math.min(held as number, limits.regionCount ?? PREFLIGHT_REGION_FIELD_LIMIT)
      : undefined
  const boundedPreflightRegion = (held: unknown): PreflightRegion[] => {
    if (!held || typeof held !== 'object' || Array.isArray(held)) return []
    const region = held as Record<string, unknown>
    const subject = boundedPreflightText(region['subject'], limits.regionId ?? PREFLIGHT_SUBJECT_LIMIT)
    if (subject === undefined) return []
    const fillCount = boundedRegionCount(region['fillCount'])
    const droppedPages = boundedRegionCount(region['droppedPages'])
    const droppedBlocks = boundedRegionCount(region['droppedBlocks'])
    const droppedTotal = boundedRegionCount(region['droppedTotal'])
    const droppedIds = Array.isArray(region['droppedIds'])
      ? region['droppedIds']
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
  const boundedPreflightFacts = (value: unknown): PreflightFacts => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return { pageCount: 0, pages: [], fits: [], regions: [] }
    const source = value as {
      pageCount?: unknown | undefined
      pages?: unknown | undefined
      fits?: unknown | undefined
      regions?: unknown | undefined
    }
    if (
      !Number.isSafeInteger(source.pageCount) ||
      (source.pageCount as number) < 0 ||
      !Array.isArray(source.pages) ||
      !Array.isArray(source.fits)
    ) {
      return { pageCount: 0, pages: [], fits: [], regions: [] }
    }
    const pages = source.pages.slice(0, limits.pages).flatMap((held): PreflightPageFacts[] => {
      if (!held || typeof held !== 'object' || Array.isArray(held)) return []
      const page = held as { folio?: unknown | undefined; first?: unknown | undefined; last?: unknown | undefined }
      const folio = boundedPreflightText(page.folio, limits.folio)
      if (folio === undefined) return []
      const first = boundedPreflightText(page.first, limits.block)
      const last = boundedPreflightText(page.last, limits.block)
      return [{ folio, ...(first === undefined ? {} : { first }), ...(last === undefined ? {} : { last }) }]
    })
    const fits = source.fits.slice(0, limits.fits).flatMap((held): PreflightFit[] => {
      if (!held || typeof held !== 'object' || Array.isArray(held)) return []
      const fit = held as { subject?: unknown | undefined; group?: unknown | undefined; values?: unknown | undefined }
      const subject = boundedPreflightText(fit.subject, limits.fitGroup)
      const group = boundedPreflightText(fit.group, limits.fitGroup)
      if (subject === undefined || !fit.values || typeof fit.values !== 'object' || Array.isArray(fit.values)) return []
      const values = Object.fromEntries(
        Object.entries(fit.values)
          .slice(0, limits.fitValues)
          .flatMap(([strategy, value]) => {
            const bounded = boundedPreflightText(value, limits.fitSize)
            return bounded === undefined ? [] : [[strategy.slice(0, limits.fitGroup), bounded]]
          }),
      )
      return [{ subject, ...(group === undefined ? {} : { group }), values }]
    })
    const regions = (Array.isArray(source.regions) ? source.regions : [])
      .slice(0, limits.regions ?? PREFLIGHT_REGIONS_LIMIT)
      .flatMap(boundedPreflightRegion)
    return { pageCount: Math.min(source.pageCount as number, limits.pages), pages, fits, regions }
  }
  const entries = Array.isArray(input.entries) ? input.entries : []
  const facts = boundedPreflightFacts(input.facts)
  const coverage = (() => {
    const countCoverage = (value: unknown, limit: number): PreflightCountCoverage | undefined => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return { measured: 0, total: 0 }
      const source = value as { measured?: unknown | undefined; total?: unknown | undefined }
      if (
        !Number.isSafeInteger(source.measured) ||
        (source.measured as number) < 0 ||
        !Number.isSafeInteger(source.total) ||
        (source.total as number) < 0
      ) {
        return undefined
      }
      const inputMeasured = source.measured as number
      const inputTotal = source.total as number
      const total = Math.min(inputTotal, limit)
      let measured = Math.min(inputMeasured, total)
      if (inputMeasured < inputTotal && measured === total && total > 0) measured = total - 1
      return { measured, total }
    }
    const slotCoverage = (value: unknown): PreflightCountCoverage =>
      countCoverage(value, limits.slots ?? PREFLIGHT_SLOTS_LIMIT) ?? { measured: 0, total: 0 }
    if (!input.coverage || typeof input.coverage !== 'object' || Array.isArray(input.coverage)) {
      return { measured: facts.pageCount, total: facts.pageCount, slots: { measured: 0, total: 0 } }
    }
    const source = input.coverage as { measured?: unknown | undefined; total?: unknown | undefined; slots?: unknown | undefined }
    const pageCoverage = countCoverage(source, limits.pages)
    if (!pageCoverage) {
      return { measured: facts.pageCount, total: facts.pageCount, slots: slotCoverage(source.slots) }
    }
    return { ...pageCoverage, slots: slotCoverage(source.slots) }
  })()
  const counts: Partial<Record<PreflightCheck, number>> = {}
  const omitted: Partial<Record<PreflightCheck, number>> = {}
  const omittedLimit = 10_000
  if (input.omitted && typeof input.omitted === 'object' && !Array.isArray(input.omitted)) {
    for (const check of limits.checks) {
      const value = (input.omitted as Record<string, unknown>)[check]
      if (Number.isSafeInteger(value) && (value as number) >= 0) omitted[check] = Math.min(value as number, omittedLimit)
    }
  }
  const addOmitted = (check: PreflightCheck): void => {
    omitted[check] = Math.min((omitted[check] ?? 0) + 1, omittedLimit)
  }
  const issues: (PreflightIssue & { order: number })[] = []
  const ids = new Set<string>()
  const scanLimit = limits.issuesPerCheck * limits.checks.length * 4
  const addIssue = (value: unknown, order: number): void => {
    const issue = boundedPreflightEntry(value, order)
    if (!issue || ids.has(issue.id)) return
    ids.add(issue.id)
    const check = issue.check
    counts[check] = (counts[check] ?? 0) + 1
    if ((counts[check] ?? 0) > limits.issuesPerCheck) {
      addOmitted(check)
      return
    }
    issues.push(issue)
  }
  for (let order = 0; order < Math.min(entries.length, scanLimit); order += 1) {
    const entry = entries[order]
    if (isCoverageIncompleteEntry(entry)) continue
    addIssue(entry, order)
  }
  coverageIncompleteEntries(coverage, options.unit ?? 'page').forEach((entry, index) => {
    addIssue(entry, entries.length + index)
  })
  issues.sort((a, b) => {
    const severity = Number(b.severity === 'error') - Number(a.severity === 'error')
    if (severity) return severity
    const check = limits.checks.indexOf(a.check) - limits.checks.indexOf(b.check)
    return check || a.order - b.order
  })
  const cleanIssues = issues.map(({ order: _, ...issue }) => issue)
  const status = cleanIssues.some((issue) => issue.severity === 'error') ? 'errors' : cleanIssues.length ? 'warnings' : 'clean'
  return { status, issues: cleanIssues, omitted, facts, coverage }
}

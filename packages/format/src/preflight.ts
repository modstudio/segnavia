import type { FontFailure } from './fonts.ts'
import type { PreflightCheck } from './preflight-profile.ts'
import type { PreflightCountCoverage } from './preflight-report-bounds.ts'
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
  readonly folio?: string
  readonly block?: string
}

export interface PreflightEntry {
  readonly check: PreflightCheck
  readonly subject: string
  readonly message: string
  readonly location?: PreflightLocation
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
  return (
    `Output was refused because overflow could not be measured for slots: ${keys.map((key) => `"${key}"`).join(', ')}. ` +
    `Ensure each filled slot frame becomes ready before the output deadline, or change the slot's overflow from 'refuse'.`
  )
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
    const details = [weight === undefined ? undefined : `weight ${String(weight)}`, failure.style, failure.unicodeRange].filter(Boolean)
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

export {
  BOUND_PREFLIGHT_REPORT_HELPER_FUNCTIONS,
  boundPreflightReport,
  PREFLIGHT_BLOCK_LIMIT,
  PREFLIGHT_DROPPED_IDS_LIMIT,
  PREFLIGHT_FIT_GROUP_LIMIT,
  PREFLIGHT_FIT_SIZE_LIMIT,
  PREFLIGHT_FIT_VALUES_LIMIT,
  PREFLIGHT_FITS_LIMIT,
  PREFLIGHT_FOLIO_LIMIT,
  PREFLIGHT_ISSUES_PER_CHECK,
  PREFLIGHT_MESSAGE_LIMIT,
  PREFLIGHT_PAGES_LIMIT,
  PREFLIGHT_REGION_FIELD_LIMIT,
  PREFLIGHT_REGIONS_LIMIT,
  PREFLIGHT_SLOTS_LIMIT,
  PREFLIGHT_SUBJECT_LIMIT,
  type PreflightCountCoverage,
  type PreflightCoverage,
  type PreflightCoverageUnit,
  type PreflightFacts,
  type PreflightFit,
  type PreflightIssue,
  type PreflightPageFacts,
  type PreflightReport,
} from './preflight-report-bounds.ts'

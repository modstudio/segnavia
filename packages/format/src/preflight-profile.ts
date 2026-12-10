import { z } from 'zod'

export const PREFLIGHT_CHECKS = [
  'fit-limit',
  'region-truncated',
  'region-overset',
  'furniture-overset',
  'inline-overflow',
  'hj-violations',
  'margin-overset',
  'slot-overset',
  'font-missing',
  'placement-missing',
  'css-var-invalid',
  'css-url-network',
  'layout-report',
  'coverage-incomplete',
  'device-shot',
] as const

export type PreflightCheck = (typeof PREFLIGHT_CHECKS)[number]
export type PreflightSeverity = 'off' | 'warning' | 'error'
export type PreflightProfile = Readonly<Record<PreflightCheck, PreflightSeverity>>
export type PreflightPreset = 'default' | 'strict' | 'off'

const PREFLIGHT_PRESETS_NAMES = ['default', 'strict', 'off'] as const
const PREFLIGHT_SEVERITIES = ['off', 'warning', 'error'] as const
const preflightSeverities = new Set<unknown>(PREFLIGHT_SEVERITIES)

function preflightSeverity(check: PreflightCheck) {
  return z
    .enum(PREFLIGHT_SEVERITIES, {
      error: (issue) =>
        `Preflight severity ${JSON.stringify(issue.input)} for ${check} is invalid; use "off", "warning", or "error" to clear this refusal.`,
    })
    .optional()
}

const preflightSeverityShape = Object.fromEntries(PREFLIGHT_CHECKS.map((check) => [check, preflightSeverity(check)])) as Record<
  PreflightCheck,
  ReturnType<typeof preflightSeverity>
>

export const PreflightProfileInput = z.union(
  [
    z.enum(PREFLIGHT_PRESETS_NAMES, {
      error: (issue) =>
        `Preflight preset ${JSON.stringify(issue.input)} is unknown; use "default", "strict", or "off" to clear this refusal.`,
    }),
    z.strictObject(preflightSeverityShape, {
      error: (issue) => {
        if (issue.code !== 'unrecognized_keys')
          return 'The preflight profile is invalid; use a preset name or a check-to-severity map to clear this refusal.'
        return `Preflight check ${JSON.stringify(issue.keys[0])} is unknown; remove it from the profile to clear this refusal.`
      },
    }),
  ],
  {
    error: (issue) => {
      if (typeof issue.input === 'string') {
        return `Preflight preset ${JSON.stringify(issue.input)} is unknown; use "default", "strict", or "off" to clear this refusal.`
      }
      if (issue.input && typeof issue.input === 'object' && !Array.isArray(issue.input)) {
        const input = issue.input as Record<string, unknown>
        const unknown = Object.keys(input).find((check) => !(PREFLIGHT_CHECKS as readonly string[]).includes(check))
        if (unknown !== undefined)
          return `Preflight check ${JSON.stringify(unknown)} is unknown; remove it from the profile to clear this refusal.`
        const invalid = PREFLIGHT_CHECKS.find((check) => input[check] !== undefined && !preflightSeverities.has(input[check]))
        if (invalid !== undefined) {
          return `Preflight severity ${JSON.stringify(input[invalid])} for ${invalid} is invalid; use "off", "warning", or "error" to clear this refusal.`
        }
      }
      return 'The preflight profile is invalid; use a preset name or a check-to-severity map to clear this refusal.'
    },
  },
)
export type PreflightProfileInput = z.input<typeof PreflightProfileInput>

const profile = (severity: PreflightSeverity): PreflightProfile =>
  Object.freeze(Object.fromEntries(PREFLIGHT_CHECKS.map((check) => [check, severity])) as Record<PreflightCheck, PreflightSeverity>)

export const PREFLIGHT_PRESETS: Readonly<Record<PreflightPreset, PreflightProfile>> = Object.freeze({
  default: Object.freeze({ ...profile('warning'), 'device-shot': 'off' }),
  strict: profile('error'),
  off: profile('off'),
})

export function resolvePreflightProfile(input: PreflightProfileInput = 'default'): PreflightProfile {
  const parsed = PreflightProfileInput.parse(input)
  if (typeof parsed === 'string') return PREFLIGHT_PRESETS[parsed]
  const resolved = { ...PREFLIGHT_PRESETS.default }
  for (const check of PREFLIGHT_CHECKS) {
    const severity = parsed[check]
    if (severity === undefined) continue
    resolved[check] = severity
  }
  return Object.freeze(resolved)
}

export function preflightEnabled(profile: PreflightProfile): boolean {
  return PREFLIGHT_CHECKS.some((check) => profile[check] !== 'off')
}

export function regionOverflowRefusalEnabled(profile?: PreflightProfile): boolean {
  return profile?.['region-overset'] !== 'off'
}

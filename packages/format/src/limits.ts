import { z } from 'zod'
import { closedObject, includes, isRecord } from './closed-object.ts'

const TOP_LEVEL_LIMITS = [
  { measure: 'pages', subject: 'composed flow', unit: 'papers' },
  { measure: 'sheets', subject: 'PDF', unit: 'sheets' },
  { measure: 'bytes', subject: 'output file', unit: 'bytes' },
  { measure: 'slides', subject: 'deck', unit: 'slides' },
  { measure: 'slideBytes', subject: 'slide', unit: 'UTF-8 bytes' },
  { measure: 'notesBytes', subject: 'slide notes', unit: 'UTF-8 bytes' },
  { measure: 'descriptionTextChars', subject: 'concise document description block text', unit: 'Unicode code points' },
] as const

const LOCAL_FONT_LIMITS = [
  { measure: 'count', subject: 'local fonts', unit: 'faces' },
  { measure: 'bytes', subject: 'local fonts', unit: 'decoded bytes' },
] as const

const ASSET_LIMITS = [
  { measure: 'bytes', subject: 'document assets', unit: 'bytes' },
  { measure: 'each', subject: 'asset', unit: 'bytes' },
] as const

const INPUT_LIMITS = [
  { measure: 'bytes', subject: 'received PDF', unit: 'bytes' },
  { measure: 'streamBytes', subject: 'received PDF stream', unit: 'decoded bytes' },
] as const

const FONT_SOURCE_LIMITS = [
  {
    measure: 'bytes',
    subject: 'font family',
    unit: 'bytes',
    clearing: "raise the font source's limits.bytes option, or use a smaller font family",
  },
  { measure: 'each', subject: 'font face', unit: 'bytes', clearing: "raise the font source's limits.each option, or use a smaller font" },
] as const

type TopLevelMeasure = (typeof TOP_LEVEL_LIMITS)[number]['measure']
type LocalFontMeasure = (typeof LOCAL_FONT_LIMITS)[number]['measure']
type AssetMeasure = (typeof ASSET_LIMITS)[number]['measure']
type InputMeasure = (typeof INPUT_LIMITS)[number]['measure']
type FontSourceMeasure = (typeof FONT_SOURCE_LIMITS)[number]['measure']

export type DocumentLimits = Pick<Limits, 'pages' | 'descriptionTextChars'>
export type LimitMeasure =
  | TopLevelMeasure
  | `localFonts.${LocalFontMeasure}`
  | `assets.${AssetMeasure}`
  | `input.${InputMeasure}`
  | `fontSource.${FontSourceMeasure}`
export type PageLimitSource = 'document' | 'default' | 'host'

export interface ResolvedLimits extends Limits {
  pages: number
  pagesSource: PageLimitSource
  descriptionTextChars: number
  localFonts: Record<LocalFontMeasure, number>
  assets: Record<AssetMeasure, number>
  input: Record<InputMeasure, number>
}

export const DEFAULT_PAGE_LIMIT = 500

export const DEFAULT_LIMITS = {
  pages: DEFAULT_PAGE_LIMIT,
  descriptionTextChars: 240,
  localFonts: { count: 64, bytes: 32 * 1024 * 1024 },
  assets: { bytes: 50 * 1024 * 1024, each: 10 * 1024 * 1024 },
  input: { bytes: 100 * 1024 * 1024, streamBytes: 16 * 1024 * 1024 },
} as const satisfies Pick<ResolvedLimits, 'pages' | 'descriptionTextChars' | 'localFonts' | 'assets' | 'input'>

const REMOVED_LIMIT_NAMES: Record<string, string> = {
  maxSheets: 'limits.sheets',
  maxBytes: 'limits.bytes',
  maxSlides: 'limits.slides',
  maxSlideBytes: 'limits.slideBytes',
  maxNotesBytes: 'limits.notesBytes',
  'localFonts.limits': 'limits.localFonts',
}

const TOP_LEVEL_MEASURES = TOP_LEVEL_LIMITS.map(({ measure }) => measure)

function invalidInteger(value: unknown): boolean {
  return typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0
}

function integerMessage(subject: string, field: string): string {
  return `The ${subject} ${field} limit must be a non-negative safe integer; pass a valid ${field} limit to clear this refusal.`
}

function unknownMessage(subject: string, field: string): string {
  const replacement = REMOVED_LIMIT_NAMES[field]
  const action = replacement ? `use ${replacement}` : `remove the unknown ${field} setting`
  return `The ${subject} limits include ${field}, which is not a current limit; ${action} to clear this refusal.`
}

function documentLimits(value: unknown, ctx: z.RefinementCtx): unknown {
  if (!isRecord(value)) return value
  const source = value
  for (const key of Object.keys(source)) {
    if (key === 'pages' || key === 'descriptionTextChars') continue
    const field = `limits.${key}`
    const hostLimit = key === 'localFonts' || key === 'assets' || key === 'input' || includes(TOP_LEVEL_MEASURES, key)
    ctx.addIssue({
      code: 'custom',
      path: [key],
      message: hostLimit
        ? `${field} is a host limit; remove it from the document and pass it in the host limits to clear this refusal.`
        : unknownMessage('document', REMOVED_LIMIT_NAMES[key] ? key : field),
    })
  }
  if (source['pages'] !== undefined && invalidInteger(source['pages'])) {
    ctx.addIssue({ code: 'custom', path: ['pages'], message: integerMessage('document', 'limits.pages') })
  }
  if (source['descriptionTextChars'] !== undefined && invalidInteger(source['descriptionTextChars'])) {
    ctx.addIssue({ code: 'custom', path: ['descriptionTextChars'], message: integerMessage('document', 'limits.descriptionTextChars') })
  }
  return {
    ...(source['pages'] === undefined ? {} : { pages: source['pages'] }),
    ...(source['descriptionTextChars'] === undefined ? {} : { descriptionTextChars: source['descriptionTextChars'] }),
  }
}

export const DocumentLimitsValue = z.preprocess(
  documentLimits,
  closedObject({ pages: z.number().optional(), descriptionTextChars: z.number().optional() }),
)

export function resolveLimits(document: DocumentLimits | undefined, host: Limits | undefined): ResolvedLimits {
  const documentPages = document?.pages ?? DEFAULT_LIMITS.pages
  const hostBinds = host?.pages !== undefined && host.pages < documentPages
  return {
    ...host,
    pages: hostBinds && host.pages !== undefined ? host.pages : documentPages,
    pagesSource: hostBinds ? 'host' : document?.pages === undefined ? 'default' : 'document',
    descriptionTextChars: Math.min(
      document?.descriptionTextChars ?? DEFAULT_LIMITS.descriptionTextChars,
      host?.descriptionTextChars ?? Number.POSITIVE_INFINITY,
    ),
    localFonts: {
      count: host?.localFonts?.count ?? DEFAULT_LIMITS.localFonts.count,
      bytes: host?.localFonts?.bytes ?? DEFAULT_LIMITS.localFonts.bytes,
    },
    assets: {
      bytes: host?.assets?.bytes ?? DEFAULT_LIMITS.assets.bytes,
      each: host?.assets?.each ?? DEFAULT_LIMITS.assets.each,
    },
    input: {
      bytes: host?.input?.bytes ?? DEFAULT_LIMITS.input.bytes,
      streamBytes: host?.input?.streamBytes ?? DEFAULT_LIMITS.input.streamBytes,
    },
  }
}

interface UnknownKeysIssue {
  code: string
  keys?: string[] | undefined
}

function limitsUnknownMessage(issue: UnknownKeysIssue, subject: string, prefix = ''): string | undefined {
  if (issue.code !== 'unrecognized_keys' || issue.keys === undefined) return undefined
  return issue.keys.map((key) => unknownMessage(subject, prefix ? `${prefix}.${key}` : key)).join(' ')
}

function limitInteger(subject: string, field: string) {
  const message = integerMessage(subject, field)
  return z.number({ error: message }).refine((value) => Number.isSafeInteger(value) && value >= 0, { message })
}

function nestedLimitsError(issue: UnknownKeysIssue, subject: string, prefix: 'localFonts' | 'assets' | 'input'): string | undefined {
  return issue.code === 'invalid_type'
    ? `The ${subject} limits.${prefix} limit must be an object; pass valid limits.${prefix} to clear this refusal.`
    : limitsUnknownMessage(issue, subject, prefix)
}

function limitsSchema(subject: string) {
  return z.strictObject(
    {
      pages: limitInteger(subject, 'limits.pages').optional(),
      sheets: limitInteger(subject, 'limits.sheets').optional(),
      bytes: limitInteger(subject, 'limits.bytes').optional(),
      slides: limitInteger(subject, 'limits.slides').optional(),
      slideBytes: limitInteger(subject, 'limits.slideBytes').optional(),
      notesBytes: limitInteger(subject, 'limits.notesBytes').optional(),
      descriptionTextChars: limitInteger(subject, 'limits.descriptionTextChars').optional(),
      localFonts: z
        .strictObject(
          {
            count: limitInteger(subject, 'limits.localFonts.count').optional(),
            bytes: limitInteger(subject, 'limits.localFonts.bytes').optional(),
          },
          { error: (issue) => nestedLimitsError(issue, subject, 'localFonts') },
        )
        .optional(),
      assets: z
        .strictObject(
          { bytes: limitInteger(subject, 'limits.assets.bytes').optional(), each: limitInteger(subject, 'limits.assets.each').optional() },
          { error: (issue) => nestedLimitsError(issue, subject, 'assets') },
        )
        .optional(),
      input: z
        .strictObject(
          {
            bytes: limitInteger(subject, 'limits.input.bytes').optional(),
            streamBytes: limitInteger(subject, 'limits.input.streamBytes').optional(),
          },
          { error: (issue) => nestedLimitsError(issue, subject, 'input') },
        )
        .optional(),
    },
    {
      error: (issue) =>
        issue.code === 'invalid_type'
          ? `The ${subject} limits must be an object; pass valid limits to clear this refusal.`
          : limitsUnknownMessage(issue, subject),
    },
  )
}

export const Limits = limitsSchema('host')
export type Limits = z.input<typeof Limits>

export function parseLimits(input: unknown, subject: string): Limits | undefined {
  if (input === undefined) return undefined
  const result = (subject === 'host' ? Limits : limitsSchema(subject)).safeParse(input)
  if (!result.success) throw new RangeError(result.error.issues[0]?.message)
  return result.data
}

interface LimitText {
  subject: string
  unit: string
  clearing?: string
}

function isLimitTextMap(value: unknown): value is Record<LimitMeasure, LimitText> {
  return (
    isRecord(value) &&
    Object.values(value).every((text) => isRecord(text) && typeof text['subject'] === 'string' && typeof text['unit'] === 'string')
  )
}

const limitTextEntries = Object.fromEntries(
  [
    ...TOP_LEVEL_LIMITS,
    ...LOCAL_FONT_LIMITS.map(({ measure, ...text }) => ({ measure: `localFonts.${measure}`, ...text })),
    ...ASSET_LIMITS.map(({ measure, ...text }) => ({ measure: `assets.${measure}`, ...text })),
    ...INPUT_LIMITS.map(({ measure, ...text }) => ({ measure: `input.${measure}`, ...text })),
    ...FONT_SOURCE_LIMITS.map(({ measure, ...text }) => ({ measure: `fontSource.${measure}`, ...text })),
  ].map(({ measure, ...text }) => [measure, text]),
)
if (!isLimitTextMap(limitTextEntries)) throw new Error('limit refusal text is incomplete')
const TEXT = limitTextEntries

const PAGE_CLEAR: Record<PageLimitSource, string> = {
  document: 'declare a higher limits.pages on the document, or shorten the content',
  default: 'declare a higher limits.pages on the document, or shorten the content',
  host: "raise the host's limits.pages, or shorten the content",
}

export interface LimitRefusalOptions {
  where?: string | undefined
  pagesSource?: PageLimitSource | undefined
  setting?: string | undefined
  /** The actual is a lower bound: the measurement stopped once it passed the limit. */
  atLeast?: boolean | undefined
}

export interface LimitExceeded {
  measure: LimitMeasure
  limit: number
  actual: number
  where?: string
  message: string
}

export const LIMIT_ACTUAL_PLACEHOLDER = '{{limit.actual}}'

function clearingAction(measure: LimitMeasure, options: LimitRefusalOptions): string {
  const defined = TEXT[measure].clearing
  if (defined !== undefined) return defined
  if (measure === 'pages') return PAGE_CLEAR[options.pagesSource ?? 'document']
  const setting = options.setting ?? `limits.${measure}`
  return `raise the host's ${setting}, or reduce the content`
}

function refusal(measure: LimitMeasure, actual: string | number, limit: number, options: LimitRefusalOptions): string {
  const text = TEXT[measure]
  const subject = options.where ? `${text.subject} for ${options.where}` : text.subject
  return `The ${subject} is ${options.atLeast ? 'at least ' : ''}${actual} ${text.unit}, above the ${measure} limit of ${limit}; ${clearingAction(measure, options)} to clear this refusal.`
}

export function limitRefusal(measure: LimitMeasure, actual: number, limit: number, options: LimitRefusalOptions = {}): string {
  return refusal(measure, actual, limit, options)
}

export function limitExceeded(measure: LimitMeasure, actual: number, limit: number, options: LimitRefusalOptions = {}): LimitExceeded {
  return {
    measure,
    limit,
    actual,
    ...(options.where === undefined ? {} : { where: options.where }),
    message: limitRefusal(measure, actual, limit, options),
  }
}

export class LimitExceededError extends RangeError {
  override name = 'LimitExceededError'
  readonly exceeded: readonly LimitExceeded[]

  constructor(measure: LimitMeasure, actual: number, limit: number, options?: LimitRefusalOptions)
  constructor(exceeded: readonly [LimitExceeded, ...LimitExceeded[]], message?: string)
  constructor(
    measureOrExceeded: LimitMeasure | readonly [LimitExceeded, ...LimitExceeded[]],
    actualOrMessage?: number | string,
    limit?: number,
    options: LimitRefusalOptions = {},
  ) {
    let entries: readonly LimitExceeded[]
    if (typeof measureOrExceeded === 'string') {
      if (typeof actualOrMessage !== 'number' || limit === undefined) throw new TypeError('a limit refusal needs actual and limit numbers')
      entries = [limitExceeded(measureOrExceeded, actualOrMessage, limit, options)]
    } else entries = measureOrExceeded
    super(typeof actualOrMessage === 'string' ? actualOrMessage : entries.map(({ message }) => message).join('; '))
    this.exceeded = entries
  }
}

export function isLimitExceeded(error: unknown): error is Error & { exceeded: readonly LimitExceeded[] } {
  if (!(error instanceof Error) || !('exceeded' in error) || !Array.isArray(error.exceeded) || error.exceeded.length === 0) return false
  return error.exceeded.every(
    (entry) =>
      typeof entry === 'object' &&
      entry !== null &&
      typeof entry.measure === 'string' &&
      Object.hasOwn(TEXT, entry.measure) &&
      typeof entry.limit === 'number' &&
      typeof entry.actual === 'number' &&
      typeof entry.message === 'string' &&
      (entry.where === undefined || typeof entry.where === 'string'),
  )
}

export function limitRefusalTemplate(measure: LimitMeasure, limit: number, options: LimitRefusalOptions = {}): string {
  return refusal(measure, LIMIT_ACTUAL_PLACEHOLDER, limit, options)
}

export function fillLimitRefusal(template: string, actual: number): string {
  return template.split(LIMIT_ACTUAL_PLACEHOLDER).join(String(actual))
}

export interface LocalFontLimitFace {
  family: string
  bytes: number
}

export function localFontLimitExceeded(
  faces: readonly LocalFontLimitFace[],
  limits: ResolvedLimits['localFonts'],
): LimitExceeded | undefined {
  if (faces.length > limits.count) {
    const options = { where: JSON.stringify(faces[limits.count]?.family ?? 'unknown family') }
    return limitExceeded('localFonts.count', faces.length, limits.count, options)
  }
  let bytes = 0
  for (const face of faces) {
    bytes += face.bytes
    if (bytes > limits.bytes) return limitExceeded('localFonts.bytes', bytes, limits.bytes, { where: JSON.stringify(face.family) })
  }
  return undefined
}

export function localFontLimitRefusal(faces: readonly LocalFontLimitFace[], limits: ResolvedLimits['localFonts']): string | undefined {
  return localFontLimitExceeded(faces, limits)?.message
}

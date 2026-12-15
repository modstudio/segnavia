import { parseLimits } from '@segnavia/format'
import { DECK_PDF_HOST_PATHS } from './deck-render-option-schemas.ts'
import { DECK_VIDEO_HOST_PATHS } from './deck-video-option-schema.ts'
import { RenderRefusedError } from './errors.ts'
import type { MergePdfsOptions } from './merge-pdf-options.ts'
import { checkedPlacements, checkRenderProgress, type RenderOptions } from './options.ts'
import { type RenderPreflightOptions, resolveRenderPreflight } from './preflight.ts'
import { renderOptionRefusal } from './render-option-errors.ts'
import { RENDER_OPTION_KEYS } from './render-option-keys.ts'
import type { HostPath } from './render-option-schema-shared.ts'
import {
  BOOK_PDF_HOST_PATHS,
  BOOK_PLAN_HOST_PATHS,
  COVER_IMAGE_HOST_PATHS,
  MERGE_PDFS_HOST_PATHS,
  PAGE_IMAGE_HOST_PATHS,
  PAGE_PDF_HOST_PATHS,
  PAGES_PDF_HOST_PATHS,
  PDF_PAGE_IMAGE_HOST_PATHS,
  PROOF_IMAGE_HOST_PATHS,
  RENDER_OPTION_SCHEMAS,
  type RenderOptionSchemaCall,
  SLIDE_IMAGE_HOST_PATHS,
  STAMP_PDF_HOST_PATHS,
} from './render-option-schemas.ts'
import type {
  BookPdfOptions,
  BookPlanOptions,
  CoverImageOptions,
  DeckPdfOptions,
  DeckVideoOptions,
  PageImageOptions,
  PagePdfOptions,
  PagesPdfOptions,
  ParsedBookPdfOptions,
  ParsedCoverImageOptions,
  ParsedDeckPdfOptions,
  ParsedPageImageOptions,
  ParsedPagePdfOptions,
  ParsedPagesPdfOptions,
  ParsedPdfPageImageOptions,
  ParsedSlideImageOptions,
  PdfPageImageOptions,
  ProofImageOptions,
  SlideImageOptions,
  StampPdfOptions,
} from './renderer.ts'

type DataNormalizer = (value: unknown) => unknown
type RenderSchemaOptions =
  | BookPdfOptions
  | BookPlanOptions
  | CoverImageOptions
  | DeckPdfOptions
  | DeckVideoOptions
  | PageImageOptions
  | PagePdfOptions
  | PagesPdfOptions
  | PdfPageImageOptions
  | ProofImageOptions
  | SlideImageOptions
  | StampPdfOptions
  | MergePdfsOptions

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function isIterable(value: unknown): value is Iterable<unknown> {
  if (!value || typeof value === 'string' || (typeof value !== 'object' && typeof value !== 'function')) return false
  return Symbol.iterator in value && typeof value[Symbol.iterator] === 'function'
}

const materializeOrigins: DataNormalizer = (value) => (isIterable(value) && !Array.isArray(value) ? [...value] : value)
const omitEmptyHostObject: DataNormalizer = (value) => (isRecord(value) && Object.keys(value).length === 0 ? undefined : value)

const DATA_NORMALIZERS = {
  bookPdf: { origins: materializeOrigins },
  bookPlan: { origins: materializeOrigins },
  pagePdf: { origins: materializeOrigins },
  pagesPdf: { origins: materializeOrigins, skipRefused: omitEmptyHostObject },
  pageImage: { origins: materializeOrigins },
  coverImage: { origins: materializeOrigins },
  slideImage: { origins: materializeOrigins },
  deckPdf: { origins: materializeOrigins },
  deckVideo: { origins: materializeOrigins },
  proofImage: {},
  pdfPageImage: {},
  stampPdf: { origins: materializeOrigins },
  mergePdfs: {},
} as const satisfies Record<RenderOptionSchemaCall, Readonly<Record<string, DataNormalizer>>>

const HOST_PATHS = {
  bookPdf: BOOK_PDF_HOST_PATHS,
  bookPlan: BOOK_PLAN_HOST_PATHS,
  pagePdf: PAGE_PDF_HOST_PATHS,
  pagesPdf: PAGES_PDF_HOST_PATHS,
  pageImage: PAGE_IMAGE_HOST_PATHS,
  coverImage: COVER_IMAGE_HOST_PATHS,
  slideImage: SLIDE_IMAGE_HOST_PATHS,
  deckPdf: DECK_PDF_HOST_PATHS,
  deckVideo: DECK_VIDEO_HOST_PATHS,
  proofImage: PROOF_IMAGE_HOST_PATHS,
  pdfPageImage: PDF_PAGE_IMAGE_HOST_PATHS,
  stampPdf: STAMP_PDF_HOST_PATHS,
  mergePdfs: MERGE_PDFS_HOST_PATHS,
} as const satisfies Record<RenderOptionSchemaCall, readonly HostPath[]>

const DRAW_PLACED_PDFS = {
  bookPdf: true,
  bookPlan: false,
  pagePdf: true,
  pagesPdf: true,
  pageImage: false,
  coverImage: false,
  slideImage: false,
  deckPdf: false,
  deckVideo: false,
  proofImage: false,
  pdfPageImage: false,
  stampPdf: false,
  mergePdfs: false,
} as const satisfies Record<RenderOptionSchemaCall, boolean>

function heldAt(value: Record<string, unknown>, path: HostPath): { found: boolean; value?: unknown } {
  if (!Object.hasOwn(value, path[0])) return { found: false }
  if (path.length === 1) return { found: true, value: value[path[0]] }
  const parent = value[path[0]]
  if (!isRecord(parent) || !Object.hasOwn(parent, path[1])) return { found: false }
  return { found: true, value: parent[path[1]] }
}

function withoutPath(value: Record<string, unknown>, path: HostPath): Record<string, unknown> {
  const result = { ...value }
  if (path.length === 1) {
    delete result[path[0]]
    return result
  }
  const parent = result[path[0]]
  if (isRecord(parent)) {
    const nested = { ...parent }
    delete nested[path[1]]
    result[path[0]] = nested
  }
  return result
}

function withPath(value: Record<string, unknown>, path: HostPath, held: unknown): Record<string, unknown> {
  if (path.length === 1) return { ...value, [path[0]]: held }
  const parent = value[path[0]]
  return { ...value, [path[0]]: { ...(isRecord(parent) ? parent : {}), [path[1]]: held } }
}

function normalizedData(call: RenderOptionSchemaCall, value: Record<string, unknown>): Record<string, unknown> {
  const result = { ...value }
  for (const [key, normalize] of Object.entries(DATA_NORMALIZERS[call])) {
    if (Object.hasOwn(result, key)) result[key] = normalize(result[key])
  }
  return result
}

function splitHostOptions(call: RenderOptionSchemaCall, value: Record<string, unknown>) {
  const known = RENDER_OPTION_KEYS[call]
  let data = { ...value }
  let host: Record<string, unknown> = {}
  for (const path of HOST_PATHS[call]) {
    if (!Object.hasOwn(known, path[0])) continue
    const held = heldAt(data, path)
    if (!held.found) continue
    data = withoutPath(data, path)
    if (held.value !== undefined) host = withPath(host, path, held.value)
  }
  return { data: normalizedData(call, data), host }
}

function mergeNested(data: Record<string, unknown>, host: Record<string, unknown>): Record<string, unknown> {
  const result = { ...data }
  for (const [key, value] of Object.entries(host)) {
    const existing = result[key]
    result[key] = isRecord(value) && isRecord(existing) ? { ...existing, ...value } : value
  }
  return result
}

function validateHostCallbacks(call: RenderOptionSchemaCall, value: Record<string, unknown>, host: Record<string, unknown>): void {
  const preflight = host.preflight
  if (
    isRecord(preflight) &&
    Object.hasOwn(preflight, 'report') &&
    preflight.report !== undefined &&
    typeof preflight.report !== 'function'
  ) {
    throw new RenderRefusedError(
      'The preflight option needs a report function; pass preflight: { profile, report(report) {} }, or omit report to clear this refusal.',
    )
  }
  if (call !== 'pagesPdf') return
  const skipRefused = value.skipRefused
  if (skipRefused !== undefined && skipRefused !== false && (!isRecord(skipRefused) || typeof skipRefused.report !== 'function')) {
    throw new RenderRefusedError(
      'pagesPdf options.skipRefused needs a report function; pass skipRefused: { report(refused) {} }, or omit it to clear this refusal.',
    )
  }
}

function checkHostValues(
  call: RenderOptionSchemaCall,
  value: RenderSchemaOptions,
  limits: RenderOptions['limits'],
): Partial<RenderOptions> {
  const hostValue = value as RenderOptions & { fonts?: unknown }
  if (typeof hostValue.localFonts === 'object' && hostValue.localFonts !== null && 'limits' in hostValue.localFonts) {
    parseLimits({ localFonts: { limits: hostValue.localFonts.limits } }, 'host')
  }
  if (call === 'stampPdf' && hostValue.fonts !== undefined && !Array.isArray(hostValue.fonts)) {
    throw new RenderRefusedError('stampPdf fonts needs to be an array; pass an array of font faces or omit fonts to clear this refusal.')
  }
  if (
    call === 'proofImage' &&
    (hostValue as { profile?: unknown }).profile !== undefined &&
    !((hostValue as { profile?: unknown }).profile instanceof Uint8Array)
  ) {
    throw new RenderRefusedError('proofImage profile needs to be a Uint8Array; pass profile bytes as a Uint8Array to clear this refusal.')
  }
  const placements = hostValue.placements ? checkedPlacements(hostValue.placements, limits, DRAW_PLACED_PDFS[call]) : undefined
  return {
    ...(HOST_PATHS[call].some(([key]) => key === 'assetBudget') && hostValue.assetBudget === undefined
      ? { assetBudget: { bytes: 0 } }
      : {}),
    progress: checkRenderProgress(hostValue.progress),
    ...(placements === undefined ? {} : { placements }),
  }
}

export function parseRenderCallOptions(call: 'pagePdf', value: PagePdfOptions): ParsedPagePdfOptions
export function parseRenderCallOptions(call: 'pagesPdf', value: PagesPdfOptions): ParsedPagesPdfOptions
export function parseRenderCallOptions(call: 'bookPdf', value: BookPdfOptions): ParsedBookPdfOptions
export function parseRenderCallOptions(call: 'bookPlan', value: BookPlanOptions): BookPlanOptions
export function parseRenderCallOptions(call: 'pageImage', value: PageImageOptions): ParsedPageImageOptions
export function parseRenderCallOptions(call: 'coverImage', value: CoverImageOptions): ParsedCoverImageOptions
export function parseRenderCallOptions(call: 'slideImage', value: SlideImageOptions): ParsedSlideImageOptions
export function parseRenderCallOptions(call: 'deckPdf', value: DeckPdfOptions): ParsedDeckPdfOptions
export function parseRenderCallOptions(call: 'deckVideo', value: DeckVideoOptions): DeckVideoOptions
export function parseRenderCallOptions(call: 'proofImage', value: ProofImageOptions): ProofImageOptions
export function parseRenderCallOptions(call: 'pdfPageImage', value: PdfPageImageOptions): ParsedPdfPageImageOptions
export function parseRenderCallOptions(call: 'stampPdf', value: StampPdfOptions): StampPdfOptions
export function parseRenderCallOptions(call: 'mergePdfs', value: MergePdfsOptions): MergePdfsOptions
export function parseRenderCallOptions(
  call: RenderOptionSchemaCall,
  value: RenderSchemaOptions,
):
  | BookPlanOptions
  | DeckVideoOptions
  | ParsedBookPdfOptions
  | ParsedCoverImageOptions
  | ParsedDeckPdfOptions
  | ParsedPageImageOptions
  | ParsedPagePdfOptions
  | ParsedPagesPdfOptions
  | ParsedSlideImageOptions
  | ProofImageOptions
  | ParsedPdfPageImageOptions
  | StampPdfOptions
  | MergePdfsOptions
export function parseRenderCallOptions(
  call: RenderOptionSchemaCall,
  value: RenderSchemaOptions,
):
  | BookPlanOptions
  | DeckVideoOptions
  | ParsedBookPdfOptions
  | ParsedCoverImageOptions
  | ParsedDeckPdfOptions
  | ParsedPageImageOptions
  | ParsedPagePdfOptions
  | ParsedPagesPdfOptions
  | ParsedSlideImageOptions
  | ProofImageOptions
  | ParsedPdfPageImageOptions
  | StampPdfOptions
  | MergePdfsOptions {
  const split = splitHostOptions(call, value)
  const result = RENDER_OPTION_SCHEMAS[call].safeParse(split.data)
  if (!result.success) throw renderOptionRefusal(result.error)
  if (call === 'bookPdf' && 'chunks' in result.data && result.data.chunks !== undefined && split.host['slots'] !== undefined)
    throw new RenderRefusedError('bookPdf options.chunks does not take slots; remove slots or chunks to clear this refusal')
  validateHostCallbacks(call, value, split.host)
  const merged = mergeNested(result.data, split.host)
  return {
    ...merged,
    ...(call === 'pdfPageImage' && merged.page === undefined ? { page: 1 } : {}),
    ...(call === 'deckVideo' || merged.preflight === undefined
      ? {}
      : { preflight: resolveRenderPreflight(merged.preflight as RenderPreflightOptions, call) }),
    ...checkHostValues(call, value, (result.data as { limits?: RenderOptions['limits'] }).limits),
  }
}

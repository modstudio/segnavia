import { renderIssuePath } from '@segnavia/format'
import type { CoverImageOptions } from './cover-image.ts'
import { DECK_PDF_HOST_OPTION_KEYS, DeckPdfOptionsSchema } from './deck-render-option-schemas.ts'
import { DECK_VIDEO_HOST_OPTION_KEYS, DeckVideoOptionsSchema } from './deck-video-option-schema.ts'
import { RenderRefusedError } from './errors.ts'
import type { MergePdfsOptions } from './merge-pdf-options.ts'
import type { ProofImageOptions } from './options.ts'
import {
  BOOK_PDF_HOST_OPTION_KEYS,
  BOOK_PLAN_HOST_OPTION_KEYS,
  BookPdfOptionsSchema,
  BookPlanOptionsSchema,
  COVER_IMAGE_HOST_OPTION_KEYS,
  CoverImageOptionsSchema,
  PAGE_IMAGE_HOST_OPTION_KEYS,
  PAGE_PDF_HOST_OPTION_KEYS,
  PageImageOptionsSchema,
  PagePdfOptionsSchema,
  PagesPdfOptionsSchema,
  SLIDE_IMAGE_HOST_OPTION_KEYS,
  SlideImageOptionsSchema,
} from './render-option-schemas.ts'
import type {
  BookPdfOptions,
  BookPlanOptions,
  CoverImageOptions,
  DeckPdfInputOptions,
  PageImageOptions,
  PagePdfOptions,
  PagesPdfInputOptions,
  PdfPageImageOptions,
  RenderCall,
  SlideImageOptions,
  StampPdfOptions,
} from './renderer.ts'

const RENDER_KEYS = {
  newId: true,
  edition: true,
  origins: true,
  assets: true,
  assetBudget: true,
  css: true,
  fonts: true,
  fontSource: true,
  brandSource: true,
  fontLoad: true,
  progress: true,
  localFonts: true,
  limits: true,
  boundMs: true,
  waitForPageReady: true,
  preferCssPageSize: true,
  beforeOutput: true,
  slots: true,
  placements: true,
  pageWidths: true,
  effects: true,
  overflow: true,
  marks: true,
  press: true,
} as const

const AS_OF_KEYS = { moment: true, anchors: true, asOf: true } as const
function schemaOptionKeys<const Shape extends Record<string, unknown>>(shape: Shape): Record<keyof Shape, true> {
  return Object.fromEntries(Object.keys(shape).map((key) => [key, true])) as Record<keyof Shape, true>
}

export const BOOK_PDF_OPTION_KEYS = {
  ...schemaOptionKeys(BookPdfOptionsSchema.shape),
  ...BOOK_PDF_HOST_OPTION_KEYS,
} as const satisfies Record<keyof BookPdfOptions, true>

export const BOOK_PLAN_OPTION_KEYS = {
  ...schemaOptionKeys(BookPlanOptionsSchema.shape),
  ...BOOK_PLAN_HOST_OPTION_KEYS,
} as const satisfies Record<keyof BookPlanOptions, true>

export const PAGE_PDF_OPTION_KEYS = {
  ...schemaOptionKeys(PagePdfOptionsSchema.shape),
  ...PAGE_PDF_HOST_OPTION_KEYS,
} as const satisfies Record<keyof PagePdfOptions, true>

export const PAGES_PDF_OPTION_KEYS = {
  ...schemaOptionKeys(PagesPdfOptionsSchema.shape),
  ...PAGE_PDF_HOST_OPTION_KEYS,
} as const satisfies Record<keyof PagesPdfInputOptions, true>

export const PAGE_IMAGE_OPTION_KEYS = {
  ...schemaOptionKeys(PageImageOptionsSchema.shape),
  ...PAGE_IMAGE_HOST_OPTION_KEYS,
} as const satisfies Record<keyof PageImageOptions, true>

export const COVER_IMAGE_OPTION_KEYS = {
  ...schemaOptionKeys(CoverImageOptionsSchema.shape),
  ...COVER_IMAGE_HOST_OPTION_KEYS,
} as const satisfies Record<keyof CoverImageOptions, true>

export const DECK_PDF_OPTION_KEYS = {
  ...schemaOptionKeys(DeckPdfOptionsSchema.shape),
  ...DECK_PDF_HOST_OPTION_KEYS,
} as const satisfies Record<keyof DeckPdfInputOptions, true>

export const DECK_VIDEO_OPTION_KEYS = {
  ...schemaOptionKeys(DeckVideoOptionsSchema.shape),
  ...DECK_VIDEO_HOST_OPTION_KEYS,
} as const satisfies Record<keyof import('./renderer.ts').DeckVideoInputOptions, true>

export const SLIDE_IMAGE_OPTION_KEYS = {
  ...schemaOptionKeys(SlideImageOptionsSchema.shape),
  ...SLIDE_IMAGE_HOST_OPTION_KEYS,
} as const satisfies Record<keyof SlideImageOptions, true>

export const PROOF_IMAGE_OPTION_KEYS = {
  profile: true,
  format: true,
} as const satisfies Record<keyof ProofImageOptions, true>

export const STAMP_PDF_OPTION_KEYS = {
  origins: true,
  assets: true,
  assetBudget: true,
  watermark: true,
  protection: true,
  limits: true,
  fonts: true,
  boundMs: true,
} as const satisfies Record<keyof StampPdfOptions, true>

export const MERGE_PDFS_OPTION_KEYS = {
  metadata: true,
  limits: true,
  boundMs: true,
  skipRefused: true,
} as const satisfies Record<keyof MergePdfsOptions, true>

export const PDF_PAGE_IMAGE_OPTION_KEYS = {
  page: true,
  box: true,
  width: true,
  limits: true,
} as const satisfies Record<keyof PdfPageImageOptions, true>

export type KnownOptionKeys = Readonly<Record<string, true>>

export const RENDER_OPTION_KEYS = {
  bookPdf: BOOK_PDF_OPTION_KEYS,
  bookPlan: BOOK_PLAN_OPTION_KEYS,
  pagePdf: PAGE_PDF_OPTION_KEYS,
  pagesPdf: PAGES_PDF_OPTION_KEYS,
  pageImage: PAGE_IMAGE_OPTION_KEYS,
  coverImage: COVER_IMAGE_OPTION_KEYS,
  deckPdf: DECK_PDF_OPTION_KEYS,
  deckVideo: DECK_VIDEO_OPTION_KEYS,
  slideImage: SLIDE_IMAGE_OPTION_KEYS,
  proofImage: PROOF_IMAGE_OPTION_KEYS,
  pdfPageImage: PDF_PAGE_IMAGE_OPTION_KEYS,
  stampPdf: STAMP_PDF_OPTION_KEYS,
  mergePdfs: MERGE_PDFS_OPTION_KEYS,
} as const satisfies Record<RenderCall, KnownOptionKeys>

export function unknownOptionIssues(call: RenderCall, options: unknown, known: KnownOptionKeys, path: readonly PropertyKey[] = []): string[] {
  if (!options || typeof options !== 'object' || Array.isArray(options)) return []
  return Object.keys(options)
    .filter((key) => !Object.hasOwn(known, key))
    .map((key) => `${call} ${renderIssuePath(['options', ...path, key])}: unknown option ${JSON.stringify(key)}; remove it to clear this refusal`)
}

export function refuseUnknownOptions(call: Exclude<RenderCall, 'deckPdf' | 'deckVideo'>, options: unknown): void {
  const issues = unknownOptionIssues(call, options, RENDER_OPTION_KEYS[call])
  if (issues.length > 0) throw new RenderRefusedError(issues.join('; '))
}

export function refuseUnknownNestedOptions(call: RenderCall, options: unknown, known: KnownOptionKeys, path: readonly PropertyKey[]): void {
  const issues = unknownOptionIssues(call, options, known, path)
  if (issues.length > 0) throw new RenderRefusedError(issues.join('; '))
}

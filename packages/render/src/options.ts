import {
  type BrandSource,
  type Deck,
  deckLimitsExceeded,
  type FetchKind,
  type FontFace,
  type FontFailure,
  type FontSource,
  type Limits,
  type NewId,
  type OmittedImpositionMark,
  type OriginApproval,
  PageWidths,
  parseLimits,
  placedPdfPage,
  resolveLimits,
} from '@segnavia/format'
import type { MotifsOptions, PlacementsOptions } from '@segnavia/frame/motifs'
import { type AsOfInputs, PLACED_PDF_SOURCES, PlacementResolutionError, type SlotPrintOptions } from '@segnavia/html'
import type { Page as Tab } from 'playwright-core'
import type { EffectsReport } from './effects/types.ts'
import { ReceivedPdfError, RenderLimitError, RenderRefusedError } from './errors.ts'
import type { LocalFontsOptions } from './local-fonts.ts'
import { loadPdf } from './pdf-load.ts'
import { sourcePdfPageFacts } from './placed-pdf-source.ts'
import { type ComposedPreflight, type RenderPreflightOptions, resolveRenderPreflight } from './preflight.ts'
import type { PressReport } from './press/types.ts'
import { RenderProgress, type RenderProgressOptions } from './progress.ts'
import type { PageImageDataOptions, SlideImageDataOptions } from './render-option-schemas.ts'
import type { Watermark } from './watermark-options.ts'

export type Font = FontFace

export interface AssetAnswer {
  body: Uint8Array
  contentType: string
}

export type Assets = (url: string, options: { kind: FetchKind; signal: AbortSignal }) => Promise<AssetAnswer | undefined>

export interface AssetBudget {
  bytes: number
}

export type OverflowPart = 'page' | 'front' | 'body' | 'margin'

export interface OverflowContribution {
  /** A short id or tag-and-class path locating the element. */
  locator: string
  /** Border-box pixels clipped beyond the inline start of the page. */
  clippedStart: number
  /** Border-box pixels clipped beyond the inline end of the page. */
  clippedEnd: number
}

export interface OverflowEntry {
  /** Output part printed by this entry. */
  part: OverflowPart
  /** Input position when the public render is pagesPdf. */
  inputIndex?: number
  /** Printable inline width in CSS pixels. */
  pageWidth: number
  /** Greatest document scroll width in CSS pixels. */
  extent: number
  /** Pixels clipped beyond the inline start of the page. */
  clippedStart: number
  /** Pixels clipped beyond the inline end of the page. */
  clippedEnd: number
  /** PDF scale used to preserve the print's true size. */
  scale: number
  /** Up to twenty border boxes that extend beyond the page. */
  elements: OverflowContribution[]
}

export interface OverflowReport {
  /** Kept prints in output order. */
  entries: OverflowEntry[]
}

export interface MarksReport {
  omittedMarks: OmittedImpositionMark[]
}

export interface RenderOptions {
  newId?: NewId
  edition?: string
  origins?: Iterable<OriginApproval>
  assets?: Assets
  /** @internal Shared by every browser tab opened for one render call. */
  assetBudget?: AssetBudget
  css?: string
  fonts?: Font[]
  fontSource?: FontSource
  brandSource?: BrandSource
  fontLoad?: { report?: (report: { failures: FontFailure[] }) => void }
  progress?: RenderProgressOptions
  localFonts?: LocalFontsOptions
  limits?: Limits
  boundMs?: number
  waitForPageReady?: boolean
  preferCssPageSize?: boolean
  /**
   * Receives the live page after render readiness and before output.
   *
   * The hook runs under the page's script policy. With `scripts: 'refuse'`,
   * that policy deliberately allows only nonce-bearing scripts, so CSP refuses
   * an inline script added with `tab.addScriptTag({ content })`; use
   * `tab.evaluate` to run hook code in the page. With `scripts: 'sandboxed'`,
   * author inline scripts are allowed, but hooks should still use `tab.evaluate`.
   * The nonce is not exposed.
   */
  beforeOutput?: (tab: Tab) => Promise<void>
  slots?: SlotPrintOptions
  placements?: PlacementsOptions
  pageWidths?: PageWidths
  effects?:
    | false
    | {
        raster?: { dpi?: number; quality?: number }
        report?: (report: EffectsReport) => void
      }
  overflow?: { report?: (report: OverflowReport) => void }
  marks?: { report?: (report: MarksReport) => void }
  press?: {
    /** Whether authored raster images are left for the printer or converted through the press profile. */
    images?: 'keep' | 'convert'
    /** How converted rasters are stored. Default lossless is Flate; jpeg writes four-channel CMYK as baseline DCTDecode. */
    imageEncoding?: 'lossless' | 'jpeg'
    /** JPEG quality 1 to 100, default 85; only with imageEncoding: 'jpeg'. */
    imageQuality?: number
    profile: Uint8Array
    neutralTolerance?: number
    report?: (report: PressReport) => void
  }
}

function placementPdfFailure(error: unknown): PlacementResolutionError {
  const message = error instanceof Error ? error.message : String(error)
  return new PlacementResolutionError(error instanceof ReceivedPdfError ? error.reason : 'unreadable', message)
}

function checkedPlacements(placements: NonNullable<RenderOptions['placements']>, limits: ReturnType<typeof parseLimits>, drawPlacedPdfs: boolean) {
  if (!drawPlacedPdfs) return placements
  if (placements[PLACED_PDF_SOURCES]) return placements
  const checked = new Map<string, ReturnType<typeof loadPdf>>()
  return {
    ...placements,
    async resolve(...args: Parameters<typeof placements.resolve>) {
      const answer = await placements.resolve(...args)
      if (answer?.kind !== 'media' || answer.media.format !== 'pdf' || !answer.bytes) return answer
      const address = args[0].address
      let validation = checked.get(address)
      if (!validation) {
        validation = loadPdf(answer.bytes, { source: 'received', operation: 'placements.resolve', limits: resolveLimits(undefined, limits) })
        checked.set(address, validation)
      }
      try {
        const document = await validation
        const selected = placedPdfPage(answer.media, args[0].page, args[0].box)
        if (selected !== 'no-page' && selected.page > document.getPageCount()) {
          throw new PlacementResolutionError(
            'unreadable',
            `Placement ${JSON.stringify(address)} names PDF page ${selected.page}, but the source has ${document.getPageCount()} pages.`,
          )
        }
        if (selected !== 'no-page') {
          const sourcePage = document.getPage(selected.page - 1)
          const { rotate, userUnit } = sourcePdfPageFacts(sourcePage)
          const pages = answer.media.pages?.map((page, index) => (index === selected.page - 1 ? { ...page, rotate, userUnit } : page))
          return { ...answer, media: { ...answer.media, ...(pages ? { pages } : {}) } }
        }
      } catch (error) {
        if (error instanceof PlacementResolutionError) throw error
        throw placementPdfFailure(error)
      }
      return answer
    },
    [PLACED_PDF_SOURCES]: new Map(),
  }
}

export function parseRenderOptions<T extends RenderOptions>(options: T, drawPlacedPdfs = false): Omit<T, 'progress'> & RenderOptions {
  if (typeof options.localFonts === 'object' && options.localFonts !== null && 'limits' in options.localFonts) {
    parseLimits({ localFonts: { limits: options.localFonts.limits } }, 'host')
  }
  const limits = parseLimits(options.limits, 'host')
  const placements = options.placements ? checkedPlacements(options.placements, limits, drawPlacedPdfs) : undefined
  return {
    ...options,
    origins: options.origins === undefined ? undefined : [...options.origins],
    assetBudget: { bytes: 0 },
    limits,
    progress: parseRenderProgress(options.progress),
    ...(placements ? { placements } : {}),
    ...(options.pageWidths === undefined ? {} : { pageWidths: PageWidths.parse(options.pageWidths) }),
  }
}

function parseRenderProgress(value: unknown): RenderProgressOptions | undefined {
  if (value === undefined) return undefined
  const result = RenderProgress.safeParse(value)
  if (!result.success) throw new RenderRefusedError(result.error.issues[0]?.message ?? 'The progress option is invalid; omit progress to clear this refusal.')
  return { report: result.data.report }
}

export function parseRenderHostOptions(options: RenderOptions, limits: Limits | undefined, drawPlacedPdfs = false): Partial<RenderOptions> {
  if (typeof options.localFonts === 'object' && options.localFonts !== null && 'limits' in options.localFonts) {
    parseLimits({ localFonts: { limits: options.localFonts.limits } }, 'host')
  }
  const placements = options.placements ? checkedPlacements(options.placements, limits, drawPlacedPdfs) : undefined
  return {
    assetBudget: { bytes: 0 },
    progress: parseRenderProgress(options.progress),
    ...(placements === undefined ? {} : { placements }),
  }
}

export function innerLimits(limits: Limits | undefined): Limits | undefined {
  if (limits === undefined) return undefined
  return {
    ...(limits.pages === undefined ? {} : { pages: limits.pages }),
    ...(limits.localFonts === undefined ? {} : { localFonts: limits.localFonts }),
    ...(limits.assets === undefined ? {} : { assets: limits.assets }),
  }
}

/** Slot printing renders one copy per fill; a lone copy is the whole output, so it carries the whole output's limits. */
export function copyLimits(limits: Limits | undefined, slots: SlotPrintOptions | undefined): Limits | undefined {
  return (slots?.fills?.length ?? 1) === 1 ? limits : innerLimits(limits)
}

export function enforceDeckLimits(deck: Deck, limits: Limits | undefined): void {
  const exceeded = deckLimitsExceeded(deck, limits ?? {})
  if (exceeded.length > 0) throw new RenderLimitError(exceeded as [(typeof exceeded)[number], ...typeof exceeded])
}

export const assetSetup = (options: RenderOptions): Pick<RenderOptions, 'origins' | 'assets' | 'assetBudget' | 'limits'> => ({
  origins: options.origins,
  assets: options.assets,
  assetBudget: options.assetBudget,
  limits: options.limits,
})

interface LegacyImageOptions extends RenderOptions {
  motifs?: MotifsOptions
  format?: 'png' | 'jpeg' | 'webp'
  omitBackground?: boolean
  proof?: { profile: Uint8Array }
  quality?: number[]
  scale?: number
  width?: number
  watermark?: Watermark
}

type SharedImageDataOptions = Omit<PageImageDataOptions, 'page' | 'preflight' | 'moment' | 'asOf'>
type ImageTypedFields = 'origins' | 'effects' | 'pageWidths' | 'watermark'
export type ImageOptions = Omit<SharedImageDataOptions, ImageTypedFields> &
  Pick<LegacyImageOptions, ImageTypedFields> &
  Omit<LegacyImageOptions, keyof SharedImageDataOptions>

interface LegacyPageImageOptions extends ImageOptions, AsOfInputs {
  page?: number
  preflight?: RenderPreflightOptions
}

type PageImageTypedFields = 'asOf' | 'preflight'
export type PageImageOptions = Omit<PageImageDataOptions, PageImageTypedFields> &
  Pick<LegacyPageImageOptions, PageImageTypedFields> &
  Omit<LegacyPageImageOptions, keyof PageImageDataOptions>

export type ComposedRenderInput = RenderOptions & { preflight?: RenderPreflightOptions }

type LegacySlideImageOptions = ImageOptions & ComposedRenderInput & AsOfInputs
type SlideImageTypedFields = 'asOf' | 'preflight'
export type SlideImageOptions = Omit<SlideImageDataOptions, SlideImageTypedFields> &
  Pick<LegacySlideImageOptions, SlideImageTypedFields> &
  Omit<LegacySlideImageOptions, keyof SlideImageDataOptions>

export type ComposedRenderOptions = RenderOptions & { preflight?: ComposedPreflight }

export type ParsedComposedRenderOptions<T> = Omit<T, 'preflight' | 'progress'> & ComposedRenderOptions

export function parseComposedRenderOptions<T extends ComposedRenderInput>(options: T, drawPlacedPdfs = false): ParsedComposedRenderOptions<T> {
  const parsed = parseRenderOptions(options, drawPlacedPdfs)
  const preflight = resolveRenderPreflight(options.preflight)
  return { ...parsed, ...(preflight === undefined ? {} : { preflight }) } as ParsedComposedRenderOptions<T>
}

export type PageRenderOptions = ComposedRenderInput & AsOfInputs

export type ParsedPageRenderOptions = ComposedRenderOptions & AsOfInputs

export type ParsedPageImageOptions = ParsedComposedRenderOptions<PageImageOptions>
export type ParsedSlideImageOptions = ParsedComposedRenderOptions<SlideImageOptions>

export interface ProofImageOptions {
  profile: Uint8Array
  format?: 'png' | 'jpeg' | 'webp'
}

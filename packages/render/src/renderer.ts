import type {
  CoverInput,
  DocumentInput,
  DocumentMetadata,
  FontFace,
  ImpositionInput,
  Limits,
  PageList,
  PageOrPrintedInput,
  Plan,
} from '@segnavia/format'
import type { MotifsOptions } from '@segnavia/frame/motifs'
import type { PrintOptions } from '@segnavia/frame/print-document'
import type { AsOfInputs } from '@segnavia/html'
import type { COVER_IMAGE_OMITTED } from './cover-image.ts'
import type { DeckPdfDataOptions } from './deck-render-option-schemas.ts'
import type { DeckVideoDataOptions } from './deck-video-option-schema.ts'
import type { InputRefusal } from './errors.ts'
import type { MergePdfsOptions } from './merge-pdf-options.ts'
import type {
  ComposedRenderInput,
  ComposedRenderOptions,
  ImageOptions,
  PageRenderOptions,
  ParsedComposedRenderOptions,
  ParsedPageRenderOptions,
  RenderOptions,
} from './options.ts'
import type { MergedPdf, MergePart } from './pdf-merge.ts'
import type { RenderPreflightOptions } from './preflight.ts'
import type { PdfOptions } from './protection-options.ts'
import type {
  BookPdfDataOptions,
  BookPlanDataOptions,
  CoverImageDataOptions,
  PageImageDataOptions,
  PagePdfDataOptions,
  PagesPdfDataOptions,
  PdfPageImageDataOptions,
  ProofImageDataOptions,
  SlideImageDataOptions,
  StampPdfDataOptions,
} from './render-option-schemas.ts'
import type { DeckVideo, DeckVideoProgress } from './video-options.ts'
import type { Watermark } from './watermark-options.ts'

export const RENDER_BOUND_MS = 60_000
export const PAGE_READY_BOUND_MS = 10_000
export const DEFAULT_JS_HEAP_MB = 2048
export const CONTAINER_ARGS = ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu']

export interface RendererOptions {
  executablePath: string
  ffmpegPath?: string
  args?: string[]
  // At most this many renders at once; the rest wait their turn.
  concurrency?: number
  // Caps each renderer process's JavaScript heap in megabytes. Defaults to DEFAULT_JS_HEAP_MB.
  jsHeapMb?: number
}

export interface PagesPdfInput {
  page: PageOrPrintedInput
  pageList?: PageList
}

type LegacyPagePdfOptions = PageRenderOptions & PdfOptions & { motifs?: MotifsOptions; metadata?: DocumentMetadata; watermark?: Watermark }
type PagePdfHostFields = 'origins' | 'effects' | 'preflight' | 'asOf' | 'pageWidths' | 'protection' | 'watermark'
type OptionalHostOptions<Options> = { [Field in keyof Options]?: Options[Field] | undefined }
type KeysOfUnion<Value> = Value extends unknown ? keyof Value : never
type ValueAtKey<Value, Key extends PropertyKey> = Value extends unknown ? (Key extends keyof Value ? Value[Key] : never) : never
type AddedHostFields<Data, Host> = {
  [Field in Exclude<KeysOfUnion<NonNullable<Host>>, KeysOfUnion<NonNullable<Data>>>]?: ValueAtKey<NonNullable<Host>, Field> | undefined
}
type HostExtendedField<Data, Host, FullData = Data> =
  | Data
  | Host
  | (Data extends object ? Data & AddedHostFields<FullData, Extract<NonNullable<Host>, object>> : Data)
type SchemaOptionsWithHostExtensions<DataOptions, HostExtensions> = Omit<DataOptions, keyof HostExtensions> & {
  [Field in keyof HostExtensions]?: (Field extends keyof DataOptions ? DataOptions[Field] : never) | HostExtensions[Field] | undefined
}
type PagePdfHostExtensions = OptionalHostOptions<Omit<LegacyPagePdfOptions, keyof PagePdfDataOptions>> & {
  [Field in PagePdfHostFields]?: HostExtendedField<PagePdfDataOptions[Field], LegacyPagePdfOptions[Field]> | undefined
}
type LegacyPagesPdfOptions = Omit<LegacyPagePdfOptions, 'pageList'> & {
  imposition?: ImpositionInput
  skipRefused?: false | { report(refused: readonly InputRefusal[]): void }
}
type PagesPdfHostFields = PagePdfHostFields | 'imposition' | 'skipRefused'
type PagesPdfHostExtensions = OptionalHostOptions<Omit<LegacyPagesPdfOptions, keyof PagesPdfDataOptions>> & {
  [Field in PagesPdfHostFields]?: HostExtendedField<PagesPdfDataOptions[Field], LegacyPagesPdfOptions[Field]> | undefined
}
type LegacyBookPdfOptions = ComposedRenderInput &
  PdfOptions &
  AsOfInputs & { motifs?: MotifsOptions; plan?: Plan; breaks?: string[]; watermark?: Watermark; chunks?: 'parts' }
type BookPdfHostFields = PagePdfHostFields
type BookPdfHostExtensions = OptionalHostOptions<Omit<LegacyBookPdfOptions, keyof BookPdfDataOptions>> & {
  [Field in BookPdfHostFields]?: HostExtendedField<BookPdfDataOptions[Field], LegacyBookPdfOptions[Field]> | undefined
}
type LegacyBookPlanOptions = RenderOptions & AsOfInputs & { motifs?: MotifsOptions; breaks?: string[] }
type BookPlanHostFields = 'origins' | 'effects' | 'asOf' | 'pageWidths'
type BookPlanHostExtensions = OptionalHostOptions<Omit<LegacyBookPlanOptions, keyof BookPlanDataOptions>> & {
  [Field in BookPlanHostFields]?: HostExtendedField<BookPlanDataOptions[Field], LegacyBookPlanOptions[Field]> | undefined
}
export type PagePdfOptions = SchemaOptionsWithHostExtensions<PagePdfDataOptions, PagePdfHostExtensions>
export type ParsedPagePdfOptions = ParsedPageRenderOptions &
  PdfOptions & { motifs?: MotifsOptions; metadata?: DocumentMetadata; watermark?: Watermark }
export type PagesPdfOptions = SchemaOptionsWithHostExtensions<PagesPdfDataOptions, PagesPdfHostExtensions>
export type ParsedPagesPdfOptions = Omit<ParsedPagePdfOptions, 'pageList'> & {
  imposition?: ImpositionInput
  skipRefused?: { report(refused: readonly InputRefusal[]): void }
}
type LegacyPageImageOptions = ImageOptions & AsOfInputs & { page?: number; preflight?: RenderPreflightOptions }
type ImageHostFields = 'origins' | 'effects' | 'preflight' | 'asOf' | 'pageWidths' | 'watermark'
type PageImageHostExtensions = OptionalHostOptions<Omit<LegacyPageImageOptions, keyof PageImageDataOptions>> & {
  [Field in ImageHostFields]?: HostExtendedField<PageImageDataOptions[Field], LegacyPageImageOptions[Field]> | undefined
}
export type PageImageOptions = SchemaOptionsWithHostExtensions<PageImageDataOptions, PageImageHostExtensions>
type ParsedImageOptions<Options> = Omit<Options, 'preflight' | 'progress'> & ComposedRenderOptions
export type ParsedPageImageOptions = ParsedImageOptions<PageImageOptions>
type LegacyCoverImageOptions = Omit<LegacyPageImageOptions, (typeof COVER_IMAGE_OMITTED)[number]> & {
  width: number
  format?: 'webp' | 'png'
}
type CoverImageHostExtensions = OptionalHostOptions<Omit<LegacyCoverImageOptions, keyof CoverImageDataOptions>> & {
  [Field in ImageHostFields]?: HostExtendedField<CoverImageDataOptions[Field], LegacyCoverImageOptions[Field]> | undefined
}
export type CoverImageOptions = SchemaOptionsWithHostExtensions<CoverImageDataOptions, CoverImageHostExtensions>
export type ParsedCoverImageOptions = ParsedImageOptions<CoverImageOptions>
type LegacySlideImageOptions = ImageOptions & ComposedRenderInput & AsOfInputs & Pick<PrintOptions, 'inline'>
type SlideImageHostExtensions = OptionalHostOptions<Omit<LegacySlideImageOptions, keyof SlideImageDataOptions>> & {
  [Field in ImageHostFields]?: HostExtendedField<SlideImageDataOptions[Field], LegacySlideImageOptions[Field]> | undefined
}
export type SlideImageOptions = SchemaOptionsWithHostExtensions<SlideImageDataOptions, SlideImageHostExtensions>
export type ParsedSlideImageOptions = ParsedImageOptions<SlideImageOptions>
export type BookPdfOptions = SchemaOptionsWithHostExtensions<BookPdfDataOptions, BookPdfHostExtensions>
type LegacyDeckPdfOptions = ComposedRenderInput & PdfOptions & PrintOptions & AsOfInputs & { watermark?: Watermark }
type DeckPdfHostFields = PagePdfHostFields | 'imposition'
type DeckPdfHostExtensions = OptionalHostOptions<Omit<LegacyDeckPdfOptions, keyof DeckPdfDataOptions>> & {
  [Field in DeckPdfHostFields]?: HostExtendedField<DeckPdfDataOptions[Field], LegacyDeckPdfOptions[Field]> | undefined
} & { nonce?: string | undefined }
export type DeckPdfOptions = SchemaOptionsWithHostExtensions<DeckPdfDataOptions, DeckPdfHostExtensions>
export type ParsedDeckPdfOptions = Omit<DeckPdfOptions, 'preflight' | 'progress'> &
  ComposedRenderOptions &
  PdfOptions &
  PrintOptions &
  AsOfInputs & { watermark?: Watermark }
type LegacyDeckVideoOptions = Pick<
  RenderOptions,
  | 'newId'
  | 'edition'
  | 'origins'
  | 'assets'
  | 'css'
  | 'fonts'
  | 'fontSource'
  | 'brandSource'
  | 'fontLoad'
  | 'localFonts'
  | 'limits'
  | 'boundMs'
  | 'slots'
  | 'placements'
> &
  AsOfInputs & {
    size: { width: number; height: number }
    fps?: number
    captions?: boolean
    untimedHoldMs?: number
    device?: import('@segnavia/format').Device
    playerStyle?: Record<string, string>
    playerCss?: string
    outputPath: string
    onProgress?: (progress: DeckVideoProgress) => void
    signal?: AbortSignal
  }
type DeckVideoHostFields = 'origins' | 'asOf'
type DeckVideoHostExtensions = OptionalHostOptions<Omit<LegacyDeckVideoOptions, keyof DeckVideoDataOptions>> & {
  [Field in DeckVideoHostFields]?: HostExtendedField<DeckVideoDataOptions[Field], LegacyDeckVideoOptions[Field]> | undefined
}
export type DeckVideoOptions = SchemaOptionsWithHostExtensions<DeckVideoDataOptions, DeckVideoHostExtensions>
export type ParsedBookPdfOptions = ParsedComposedRenderOptions<BookPdfOptions>
export type BookPlanOptions = SchemaOptionsWithHostExtensions<BookPlanDataOptions, BookPlanHostExtensions>
type LegacyStampPdfOptions = PdfOptions &
  Pick<RenderOptions, 'origins' | 'assets' | 'assetBudget'> & {
    watermark?: Watermark
    limits?: Limits
    fonts?: FontFace[]
    boundMs?: number
  }
type StampPdfHostFields = 'origins' | 'watermark' | 'protection'
type StampPdfHostExtensions = OptionalHostOptions<Omit<LegacyStampPdfOptions, keyof StampPdfDataOptions>> & {
  [Field in StampPdfHostFields]?: HostExtendedField<StampPdfDataOptions[Field], LegacyStampPdfOptions[Field]> | undefined
}
export type StampPdfOptions = SchemaOptionsWithHostExtensions<StampPdfDataOptions, StampPdfHostExtensions>
export type PdfPageImageOptions = PdfPageImageDataOptions
export type ParsedPdfPageImageOptions = PdfPageImageOptions & { page: number }
export type ProofImageOptions = ProofImageDataOptions & { profile: Uint8Array }
export interface Renderer {
  bookPdf(book: DocumentInput, options?: BookPdfOptions): Promise<Uint8Array>
  bookPlan(book: DocumentInput, options?: BookPlanOptions): Promise<Plan>
  pagePdf(page: PageOrPrintedInput, options?: PagePdfOptions): Promise<Uint8Array>
  pagesPdf(pages: (PageOrPrintedInput | PagesPdfInput)[], options?: PagesPdfOptions): Promise<Uint8Array>
  pageImage(page: PageOrPrintedInput, options?: PageImageOptions): Promise<Uint8Array>
  coverImage(cover: CoverInput, options: CoverImageOptions): Promise<Uint8Array>
  deckPdf(deck: DocumentInput, options?: DeckPdfOptions): Promise<Uint8Array>
  deckVideo(deck: DocumentInput, options: DeckVideoOptions): Promise<DeckVideo>
  slideImage(deck: DocumentInput, index: number, options?: SlideImageOptions): Promise<Uint8Array>
  proofImage(image: Uint8Array, options: ProofImageOptions): Promise<Uint8Array>
  pdfPageImage(bytes: Uint8Array, options: PdfPageImageOptions): Promise<Uint8Array>
  stampPdf(bytes: Uint8Array, options?: StampPdfOptions): Promise<Uint8Array>
  mergePdfs(parts: MergePart[], options: MergePdfsOptions): Promise<MergedPdf>
  close(): Promise<void>
}

export type RenderCall = Exclude<keyof Renderer, 'close'>
export type PagesPdfInputOptions = NonNullable<Parameters<Renderer['pagesPdf']>[1]>
export type DeckPdfInputOptions = NonNullable<Parameters<Renderer['deckPdf']>[1]>
export type DeckVideoInputOptions = Parameters<Renderer['deckVideo']>[1]

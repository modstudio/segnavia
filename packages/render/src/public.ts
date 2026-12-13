export { FontRefusedError } from '@segnavia/frame/fonts'
export type { MotifsOptions } from '@segnavia/frame/motifs'
export type { PreparedSlots, ResolvedPlacement, ResolvePlacement } from '@segnavia/html'
export { captureImage } from './capture-image.ts'
export { COVER_IMAGE_OMITTED, type CoverImagePlan, coverImagePlan } from './cover-image.ts'
export { type DirectoryFontSourceOptions, directoryFontSource } from './directory-font-source.ts'
export type { EffectsReport } from './effects/types.ts'
export {
  type ColorProfileUse,
  type InputRefusal,
  RenderColorProfileError,
  RendererUnavailableError,
  type RenderInputRef,
  RenderInputsRefusedError,
  RenderLimitError,
  RenderOversetError,
  RenderRefusedError,
} from './errors.ts'
export { fontFaces } from './font-faces.ts'
export type { LocalFontsOptions, LocalFontsReport } from './local-fonts.ts'
export type { MergePdfsOptions } from './merge-pdf-options.ts'
export type {
  AssetAnswer,
  Assets,
  Font,
  ImageOptions,
  MarksReport,
  OverflowContribution,
  OverflowEntry,
  OverflowPart,
  OverflowReport,
  RenderOptions,
} from './options.ts'
export { type MergedPdf, type MergePart, type PdfPartRefusal, PdfPartsRefusedError } from './pdf-merge.ts'
export { RenderPreflight, type RenderPreflightOptions } from './preflight.ts'
export type { PressDestination, PressImage, PressReport } from './press/types.ts'
export { RenderProgress, type RenderProgressOptions, type RenderStage } from './progress.ts'
export { type PdfPermissions, Protection } from './protection-options.ts'
export { parseRenderCallOptions } from './render-call-options.ts'
export { RenderTimeoutError } from './render-deadline.ts'
export { RENDER_OPTION_SCHEMAS, renderOptionJsonSchemas } from './render-option-schemas.ts'
export {
  type BookPdfOptions,
  type BookPlanOptions,
  CONTAINER_ARGS,
  type CoverImageOptions,
  DEFAULT_JS_HEAP_MB,
  type DeckPdfOptions,
  type DeckVideoOptions,
  PAGE_READY_BOUND_MS,
  type PageImageOptions,
  type PagePdfOptions,
  type PagesPdfInput,
  type PagesPdfOptions,
  type PdfPageImageOptions,
  type ProofImageOptions,
  RENDER_BOUND_MS,
  type Renderer,
  type RendererOptions,
  type SlideImageOptions,
  type StampPdfOptions,
} from './renderer.ts'
export { filledBook } from './slot-fill.ts'
export type { DeckVideo, DeckVideoProgress } from './video-options.ts'
export { Watermark } from './watermark-options.ts'

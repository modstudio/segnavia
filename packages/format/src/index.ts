// The shared JSON shapes are Zod schemas; `jsonSchemas` generates JSON Schema for hosts that do not run TypeScript.
export { AsOf, type AsOfDay, CalendarDate, Zone } from './as-of.ts'
export { formatAsOfMoment } from './as-of-moment.ts'
export {
  type AsOfFacts,
  AsOfRefusedError,
  type AsOfResolution,
  asOfRefusal,
  calendarDate,
  resolveAsOfDay,
} from './as-of-policy.ts'
export * from './board-exports.ts'
export * from './book-exports.ts'
export { type BrandSource, resolveBrand } from './brand.ts'
export {
  type CatalogFontLoad,
  type CatalogFontLoadOptions,
  catalogFontSource,
  type FontSourceLimits,
  fontSources,
} from './catalog-font-source.ts'
export { closedObject, renderIssuePath } from './closed-object.ts'
export { boundComposeProgress, COMPOSE_PROGRESS_PAGES_LIMIT, type ComposeProgress } from './compose-progress.ts'
export {
  COVER_SHEET,
  Cover,
  type CoverDigestMaterial,
  type CoverDigestOptions,
  type CoverInput,
  coverDigest,
  coverDigestMaterial,
  digestCoverMaterial,
} from './cover.ts'
export {
  Annotation,
  annotationCueIssues,
  Box,
  Cue,
  DECK_SIZE,
  Deck,
  deckLimitsExceeded,
  deckTrim,
  exceedsLimits,
  ImageFit,
  Manifest,
  MeasuredSize,
  Narration,
  PixelSize,
  PLAYBACK_MODES,
  Playback,
  type PlaybackMode,
  Point,
  PublishedShot,
  parsePlayback,
  SHOT_KEY,
  Shot,
  Slide,
  SlideContent,
  type TextNarration,
  type VoicedNarration,
  Word,
} from './deck.ts'
export { type DeckFromSlidesOptions, deckFromSlides, type SlideRow } from './deck-from-slides.ts'
export {
  DECK_VIDEO_DEFAULTS,
  DECK_VIDEO_RENDERER_VERSION,
  type DeckVideoBasisInputs,
  type DeckVideoBasisOptions,
  type DeckVideoTheme,
  deckVideoBasis,
  deckVideoBasisInputs,
} from './deck-video-basis.ts'
export { type DesignTokens, exportDesignTokens, importBrandLogo, importDesignTokens } from './design-tokens.ts'
export { deterministicNewId, documentHasId } from './deterministic-id.ts'
export {
  DEVICE_SHOT_DEVICES,
  DEVICE_SIZES,
  DEVICES,
  type Device,
  type DeviceShotDevice,
  type DeviceShotFallbacks,
  type DeviceSlideRef,
  deviceForWidth,
  deviceShotFallbacks,
  deviceStageSize,
} from './device.ts'
export {
  Direction,
  entryDirection,
  firstStrongDirection,
  htmlTextSample,
  languageDirection,
  markedTitle,
  resolveDirection,
  TextDirection,
  textDirection,
} from './direction.ts'
export { Document, type DocumentInput, type DocumentKind, type DocumentParseOptions } from './document.ts'
export { applyOps } from './document-apply.ts'
export { type AnchorSource, type DocumentDayOptions, resolveDocumentDay, resolveDocumentDayResult } from './document-day.ts'
export { diffDocuments } from './document-diff.ts'
export { fingerprintDocument, fingerprintScript, fingerprintValue, requireParsedDocument } from './document-fingerprint.ts'
export { DocumentIdRefusedError, defaultNewId, type NewId } from './document-identity.ts'
export { inverseBatch, invertOps } from './document-invert.ts'
export {
  boardFromDocument,
  bookFromDocument,
  deckFromDocument,
  documentFromBoard,
  PAGE_OR_PRINTED_KINDS,
  type PageOrPrintedInput,
  pageFromDocument,
  pageOrPrintedFromDocument,
  printedFromDocument,
} from './document-lowering.ts'
export * from './document-metadata.ts'
export { DocumentNodeInput } from './document-node-input.ts'
export { EditionNode, HeadTemplateNode, VariableNode } from './document-nodes-book.ts'
export { DocumentBatch, DocumentCollection, DocumentLocation, DocumentOp } from './document-op.ts'
export {
  DOCUMENT_NODE_MODEL,
  type DocumentEntry,
  type DocumentNodeType,
  documentEntries,
  type OperationDocument,
  type OperationNode,
} from './document-op-model.ts'
export { DOCUMENT_PROFILES } from './document-profile.ts'
export { type RebaseResult, rebaseOps } from './document-rebase.ts'
export { COVER_DRAWING_VERSION, IMAGE_DRAWING_VERSION } from './drawing-version.ts'
export { formatDuration } from './duration.ts'
export { editBoard } from './edit-board.ts'
export { EXPORTED_SCHEMAS } from './exported-schema-manifest.ts'
export {
  FILL_MAX_DEFAULT,
  FILL_MIN_DEFAULT,
  FillMode,
  type PreflightRegion,
  RegionOverflow,
} from './fill.ts'
export { FIT_STRATEGIES, FitAxis, FitBox, FitMeasurement, type FitStrategy, FitValue } from './fit.ts'
export { FOLD_KINDS, FOLD_TUCK_IN_MM, type FoldKind, foldCellPages, foldColumns, foldPageCountMessage, foldPanelMap } from './fold.ts'
export {
  computeFolios,
  computeNumberingRuns,
  type Folio,
  folioScript,
  type NumberedPage,
  Numbering,
  type NumberingRuns,
  SectionNumbering,
  sequenceFolios,
} from './folio.ts'
export { type CatalogFontFace, FontCatalog } from './font-catalog.ts'
export { collectionFaces, type ExtractedFontFace, extractFace } from './font-collection.ts'
export {
  type FontCoverageDeclaration,
  type FontCoverageFace,
  type FontCoverageGap,
  fontCoverageGaps,
} from './font-coverage.ts'
export { type ResolvedFontFace, resolveFontFace } from './font-face.ts'
export { FontFaceRefusedError } from './font-refusal.ts'
export { COLLECTION_TAG, classifyFont } from './font-signature.ts'
export {
  APP_FONT_NAME,
  APP_FONT_NAME_MESSAGE,
  type AppFont,
  AppFontDeclaration,
  type ByteFontFace,
  FONT_FORMATS,
  FONT_GENERICS,
  FontDeclaration,
  type FontFace,
  type FontFailure,
  type FontFormat,
  type FontGeneric,
  FontManifest,
  FontManifestEntry,
  FontReference,
  FontReferenceInput,
  type FontReferencesSource,
  type FontSource,
  type FontWeight,
  type FontWeightRange,
  fontManifestReferences,
  fontManifestWithReferences,
  fontWeightRange,
  fontWeightRangeCovers,
  HEBREW_UNICODE_RANGE,
  type LocalFacesInput,
  LocalFacesTransport,
  LocalFaceTransport,
  type LocalFontDeclaration,
  localFontReferences,
  matchFaces,
  persistedFontManifestWithReferences,
  rangeSample,
} from './fonts.ts'
export { HeadTemplate, HeadTemplatePart, LIBRARY_HEAD_TEMPLATES } from './head-template.ts'
export {
  fitPage,
  type Imposed,
  type ImpositionPlacement,
  impose,
  type MillimeterEdges,
  mirrorPlacement,
  type PageFit,
  type PagePlacementKind,
  type PagePlacementLayout,
  type PiecePress,
  pagePlacementLayout,
  sharedImpositionPress,
} from './imposition.ts'
export { type ImpositionSideBoxes, impositionBoxes } from './imposition-boxes.ts'
export { PAPER_FIT_TOLERANCE_MM } from './imposition-fit.ts'
export { mixedImpositionGeometryRefusal } from './imposition-geometry-policy.ts'
export {
  type ImpositionMarkEdge,
  type ImpositionSideMarks,
  impositionMarks,
  MIN_MARK_LENGTH_MM,
  type OmittedImpositionMark,
} from './imposition-marks.ts'
export { Imposition, type ImpositionInput, MAX_IMPOSITION_CELLS } from './imposition-schema.ts'
export { jsonSchemas } from './json-schemas.ts'
export { Lexicon, lexiconVersion, PronunciationEntry } from './lexicon.ts'
export { withLibraryEntries } from './library-names.ts'
export * from './limit-exports.ts'
export * from './line-numbers.ts'
export { LogicalMargin, type PageSide, PhysicalMargin, physicalMargins } from './margins.ts'
export { MEASURE_KIND_MODEL, MEASURE_KINDS, MeasuredProperty, MeasureKind } from './measured-property.ts'
export * from './measurements.ts'
export {
  MEDIA_FORMATS,
  Media,
  MediaFormat,
  type MediaInput,
  MediaPage,
  MediaText,
  mediaTextDirection,
  PAGE_BOXES,
  type PageBoxName,
  PageSelector,
  PointSize,
} from './media.ts'
export * from './motif.ts'
export { DEFAULT_READING_SPEED, type NarrationPacing, narrationTiming } from './narration-timing.ts'
export * from './numbering.ts'
export {
  type AssetRefusal,
  type AssetRefusalReason,
  approvedOrigins,
  approvedSources,
  assetRefusalText,
  authoredOrigin,
  DEFAULT_ORIGINS,
  FETCH_KINDS,
  type FetchKind,
  type OriginApproval,
  type OriginDecision,
  originDecision,
  originSet,
} from './origin-policy.ts'
export {
  DEFAULT_HEADING_LISTING,
  DEFAULT_OUTLINE_DEPTH,
  documentOutline,
  HeadingListing,
  MAX_HEADING_LEVEL,
  Outline,
  type OutlineEntry,
  OutlineHeading,
  OutlineSource,
} from './outline.ts'
export { type NarrationTiming, pacedWords, splitWords } from './paced-words.ts'
export {
  FlowingWidth,
  FULL_PAGE_SIZE,
  PAGE_WIDTHS,
  Page,
  PageBody,
  PageSize,
  PageWidths,
  type ResolvedPageWidth,
  resolvePageWidth,
} from './page.ts'
export { pageDirection } from './page-direction.ts'
export {
  CUSTOM_PAPER_MAX_MM,
  CUSTOM_PAPER_MIN_MM,
  FOLD_DASH_OFF_MM,
  FOLD_DASH_ON_MM,
  fromMillimeters,
  MARK_GAP_MM,
  MARK_LENGTH_MM,
  MARK_THICKNESS_PT,
  type MarkSegment,
  MM_PER_PT,
  NAMED_PAPERS,
  type NamedPaper,
  type NamedPaperMetadata,
  ORIENTATIONS,
  Orientation,
  PAPER_GROUPS,
  PAPER_METADATA,
  PAPER_MM,
  PAPER_UNITS,
  Paper,
  type PaperBox,
  type PaperGroup,
  PaperSize,
  PaperUnit,
  type PrintBoxes,
  PrintSetting,
  PrintSettingInput,
  PX_PER_MM,
  PX_PER_PT,
  paperPixels,
  pressBoxes,
  printBoxes,
  printPadding,
  printProperties,
  roundMillimeters,
  sheetMm,
  toMillimeters,
} from './paper.ts'
export { paperViewport, usesPressLayout } from './paper-viewport.ts'
export * from './parent-regions.ts'
export * from './parent-rules.ts'
export * from './placed-pdf-page.ts'
export {
  AssetKind,
  CropEdge,
  PLACEMENT_ACCEPTS,
  Placement,
  type PlacementContainer,
  PlacementCrop,
  type PlacementInput,
} from './placement.ts'
export { checkPlacementCycles, findPlacementCycle, type PlacementGraph } from './placement-cycle.ts'
export { PlacementRefusedError } from './placement-refusal.ts'
export { PaginatePageNote, PaginateWindow, PLAN_VERSION, Plan, PlanPage, type PlanParseOptions } from './plan.ts'
export { PLAYER_STYLE_PROPERTIES } from './player-style-properties.ts'
export * from './preflight.ts'
export {
  MarkColor,
  PRESS_GEOMETRY_FIELDS,
  PressGeometry,
  type PressGeometryField,
  type PressGeometryInput,
  Print,
  type PrintInput,
  pressSafeAreaIssues,
} from './print.ts'
export * from './printed-page-geometries.ts'
export { isPrintedPageIdentityImposition } from './printed-page-imposition.ts'
export * from './printed-pages.ts'
export { RecordFacts, RecordValues } from './record-facts.ts'
export { type AdviceFor, Refusal, type RefusalCause, type RefusalOptions } from './refusal.ts'
export { Scripts } from './scripts.ts'
export { type ShotUse, shotsUsed } from './shots-used.ts'
export * from './slot-values.ts'
export * from './slots.ts'
export { SOUND_FORMATS, Sound, SoundFormat, type SoundInput } from './sound.ts'
export { soundCover } from './sound-cover.ts'
export { soundFace } from './sound-face.ts'
export {
  brandLogo,
  type MergedStyleSheet,
  type MergeStyleSheetsResult,
  mergeStyleSheets,
  type OriginEntry,
  type StyleOrigin,
} from './style-merge.ts'
export * from './style-sheet-exports.ts'
export { carryMoment, dayWithHostMoment } from './supplied-moment.ts'
export { plainText, RunText, TextRun } from './text-run.ts'
export { MAX_SLIDE_TIMING_MS } from './timing.ts'
export * from './transition.ts'
export { type FontFetch, type UrlFontSourceOptions, urlFontSource } from './url-font-source.ts'
export {
  type ContentTextVariable,
  isContentTextVariable,
  LIBRARY_VARIABLES,
  MetaVariable,
  NumberVariable,
  RecordVariable,
  TextVariable,
  Variable,
} from './variable.ts'
export {
  bookVariableDocumentFacts,
  STANDARD_META_FIELD_READERS,
  type StandardMetaField,
  VariableDocumentFacts,
  variableReadsDocumentFacts,
} from './variable-document-facts.ts'
export { metaVariableValue, textVariableValue, type VariablePageFacts, variableValue } from './variable-value.ts'

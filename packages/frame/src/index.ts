// The headless browser entry point: the controller and the stage, page, paper
// and book elements, which bring no appearance of their own. The optional
// skin is a separate entry point (`@segnavia/frame/player`), so a host that
// draws its own controls never loads it. A server imports the pure entry
// points instead (`/bridge`, `/svg`, `/timeline`, `/print-document`).

import { SegnaviaBoard } from './board.ts'
import { SegnaviaBoardList } from './board-list.ts'
import { SegnaviaBoardToolbar } from './board-toolbar.ts'
import { SegnaviaBook } from './book.ts'
import { SegnaviaDocument } from './document.ts'
import { HEADLESS_ELEMENTS } from './headless-elements.ts'
import { SegnaviaImage, SegnaviaSound } from './media-elements.ts'
import { SegnaviaPage } from './page.ts'
import { SegnaviaPaper } from './paper.ts'
import { SegnaviaPrintedPages } from './printed-pages.ts'
import { SegnaviaStage } from './stage.ts'
import { SegnaviaThumbnail } from './thumbnail.ts'

export type {
  AsOfDay,
  ComposeProgress,
  DocumentInput,
  FontFailure,
  LimitExceeded,
  OmittedImpositionMark,
  PreflightReport,
  PrintInput,
} from '@segnavia/format'
export { isLimitExceeded, LimitExceededError, paperViewport, provisionalShape, resolvedShape } from '@segnavia/format'
export { BASE_CSS, ensureBaseStyle, ensureStyle } from './base-style.ts'
export { SegnaviaBoard } from './board.ts'
export type { BoardItemAction, BoardItemKind } from './board-actions.ts'
export type {
  BoardChangeDetail,
  BoardErrorDetail,
  BoardItemActionDetail,
  BoardListToggleDetail,
  BoardOpenDetail,
  BoardShareDetail,
  BoardViewDetail,
} from './board-events.ts'
export {
  type BoardItemSearch,
  type BoardListLabels,
  type BoardSearchErrorDetail,
  type BoardSelectDetail,
  SegnaviaBoardList,
} from './board-list.ts'
export type { BoardItemNames } from './board-names.ts'
export type { AssetPlacementsOptions, AssetResolver, ResolvedAsset, ResolvedBoardItem, UnavailableBoardItem } from './board-policy.ts'
export { boardTier, keyToView, shouldMountItem } from './board-policy.ts'
export { boardItemFrom, type ResolveBoardItem } from './board-resolutions.ts'
export type { BoardSelectionDetail, BoardSelectionEntry } from './board-selection.ts'
export { type BoardToolbarLabels, SegnaviaBoardToolbar } from './board-toolbar.ts'
export { SegnaviaBook } from './book.ts'
export type { BrandsOptions } from './brands.ts'
export { bridgeForHost, frameDocument, MESSAGE, type PageSelection, RELAYED_KEYS, StyleSheetRefusedError } from './bridge.ts'
export type { FontFailureDetail } from './bridge-message.ts'
export { formatTime } from './control-values.ts'
export {
  type ControllerOptions,
  DeckController,
  type DeckState,
  type ResolvedContent,
  type SeekPolicy,
  type WatchedState,
} from './controller.ts'
export type { DeckLoadOptions } from './deck-load-options.ts'
export { DeckRefusedError, SlideRefusedError } from './deck-refusal.ts'
export type { DesignedCover } from './designed-cover-policy.ts'
export { SegnaviaDocument } from './document.ts'
export { type FitInputs, type FittedSize, fitDesignedCover, fitSheet, THUMBNAIL_RATIOS, type ThumbnailRatio } from './fit.ts'
export { BridgeReadyTimeoutError } from './frame-entry.ts'
export { defaultFrameTitle, type FrameTitle } from './frame-title.ts'
export { type ServedFrameDocument, type ServedFrameKind, type ServeFrame, writeFrameDocument } from './frame-write.ts'
export { HEADLESS_ELEMENT_NAMES, HEADLESS_ELEMENTS } from './headless-elements.ts'
export { type DeckAction, keyAction } from './keys.ts'
export type { BoardLabels } from './labels.ts'
export type { LinkFollowDetail } from './link-follow.ts'
export { SegnaviaImage, SegnaviaSound } from './media-elements.ts'
export type { MotifsOptions, PlacementsOptions, ResolvedPlacement, ResolvePlacement } from './motif-expansion.ts'
export { SELECTION_REPLY_MS, SegnaviaPage } from './page.ts'
export { createPageElement } from './page-element.ts'
export { FontRefusedError, type FontsOptions, type ResolvedFonts, type ResolveFontsOptions, resolveFonts } from './page-fonts.ts'
export { SegnaviaPaper } from './paper.ts'
export type { Playback, PlaybackState } from './playback.ts'
export {
  type BrowserDeckValuePrintOptions,
  type BrowserPagesPrintOptions,
  type BrowserPrintOptions,
  type PrintDialogOptions,
  printDeck,
  printDeckValue,
  printPages,
  SLIDES_READY_DEADLINE_MS,
} from './print.ts'
export { htmlSlideDocument, notesLayoutGeometry, printableDeck, printablePaper } from './print-document.ts'
export { SegnaviaPrintedPages } from './printed-pages.ts'
export { createPrintedPagesElement } from './printed-pages-element.ts'
export { SlideFrameError } from './slide-frame-error.ts'
export { slotAssetFrom } from './slot-render.ts'
export type { SoundPlayDetail } from './sound-play.ts'
export { SegnaviaStage } from './stage.ts'
export type { StageFrameDetail } from './stage-frame-events.ts'
export type { StageReserve } from './stage-reserve.ts'
export { STYLED_ELEMENT_NAMES, STYLED_ELEMENTS } from './styled-elements.ts'
export { SegnaviaThumbnail } from './thumbnail.ts'
export { deckTimeline, momentAt, phaseBounds, positionAt, slideDurationMs, slideStateAt, wordAt, wordIndex } from './timeline.ts'
export { type HostTransition, type TransitionAxis, type TurnDirection, type TurnTransition, transitionFor } from './transition.ts'
export type { WatchedSeed, WatchedSeedEntry, WatchedSeedSpan } from './watched-seed.ts'

if (!customElements.get(HEADLESS_ELEMENTS.stage)) customElements.define(HEADLESS_ELEMENTS.stage, SegnaviaStage)
if (!customElements.get(HEADLESS_ELEMENTS.board)) customElements.define(HEADLESS_ELEMENTS.board, SegnaviaBoard)
if (!customElements.get(HEADLESS_ELEMENTS.boardList)) customElements.define(HEADLESS_ELEMENTS.boardList, SegnaviaBoardList)
if (!customElements.get(HEADLESS_ELEMENTS.boardToolbar)) customElements.define(HEADLESS_ELEMENTS.boardToolbar, SegnaviaBoardToolbar)
if (!customElements.get(HEADLESS_ELEMENTS.thumbnail)) customElements.define(HEADLESS_ELEMENTS.thumbnail, SegnaviaThumbnail)
if (!customElements.get(HEADLESS_ELEMENTS.page)) customElements.define(HEADLESS_ELEMENTS.page, SegnaviaPage)
if (!customElements.get(HEADLESS_ELEMENTS.printedPages)) customElements.define(HEADLESS_ELEMENTS.printedPages, SegnaviaPrintedPages)
if (!customElements.get(HEADLESS_ELEMENTS.paper)) customElements.define(HEADLESS_ELEMENTS.paper, SegnaviaPaper)
if (!customElements.get(HEADLESS_ELEMENTS.document)) customElements.define(HEADLESS_ELEMENTS.document, SegnaviaDocument)
if (!customElements.get(HEADLESS_ELEMENTS.book)) customElements.define(HEADLESS_ELEMENTS.book, SegnaviaBook)
if (!customElements.get(HEADLESS_ELEMENTS.image)) customElements.define(HEADLESS_ELEMENTS.image, SegnaviaImage)
if (!customElements.get(HEADLESS_ELEMENTS.sound)) customElements.define(HEADLESS_ELEMENTS.sound, SegnaviaSound)

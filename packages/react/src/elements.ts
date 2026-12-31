import type {
  SegnaviaBoard,
  SegnaviaBook,
  SegnaviaDocument,
  SegnaviaImage,
  SegnaviaPage,
  SegnaviaPaper,
  SegnaviaPrintedPages,
  SegnaviaSound,
  SegnaviaStage,
  SegnaviaThumbnail,
} from '@segnavia/frame'
import type {
  SegnaviaCaption,
  SegnaviaCaptions,
  SegnaviaCounter,
  SegnaviaFullscreen,
  SegnaviaMute,
  SegnaviaNotes,
  SegnaviaPaperPicker,
  SegnaviaPlay,
  SegnaviaRail,
  SegnaviaRefusal,
  SegnaviaStep,
  SegnaviaTime,
  SegnaviaTrack,
} from '@segnavia/frame/controls'
import { ELEMENT_PROPERTIES as FRAME_ELEMENTS } from '@segnavia/frame/element-properties'
import type { SegnaviaItemSettings } from '@segnavia/frame/item-settings'
import type { SegnaviaPlayer } from '@segnavia/frame/player'
import type {
  BoardProps,
  BookProps,
  CaptionProps,
  CaptionsProps,
  CounterProps,
  DocumentProps,
  FullscreenProps,
  ImageProps,
  ItemSettingsProps,
  MuteProps,
  NotesProps,
  PageProps,
  PaperPickerProps,
  PaperProps,
  PlayerProps,
  PlayProps,
  PrintedPagesProps,
  RailProps,
  RefusalProps,
  SoundProps,
  StageProps,
  StepProps,
  ThumbnailProps,
  TimeProps,
  TrackProps,
} from './props.ts'

export interface RuntimeElementDescriptor {
  tag: `segnavia-${string}`
  properties: readonly string[]
  events: Readonly<Partial<Record<string, string>>>
}

export interface ElementDescriptor<E extends object, P extends object, Tag extends `segnavia-${string}` = `segnavia-${string}`>
  extends RuntimeElementDescriptor {
  tag: Tag
  properties: readonly Extract<keyof P, string>[]
  events: Readonly<Partial<Record<Extract<keyof P, `on${string}`>, string>>>
  readonly element?: E
  readonly props?: P
}

export function invertEvents(events: Readonly<Record<string, `on${string}`>>): Readonly<Record<string, string>> {
  return Object.fromEntries(Object.entries(events).map(([event, reactEvent]) => [reactEvent, event]))
}

const reactEvents =
  <P extends object>() =>
  <Events extends readonly string[]>(
    _events: Events,
    names: Readonly<Record<Events[number], Extract<keyof P, `on${string}`>>>,
  ): Readonly<Record<Events[number], Extract<keyof P, `on${string}`>>> =>
    names

const playerEvents = reactEvents<PlayerProps>()(FRAME_ELEMENTS.player.events, {
  'segnavia-labels': 'onSegnaviaLabels',
  devicechange: 'onDevicechange',
  'segnavia-link-follow': 'onSegnaviaLinkFollow',
})
const stageEvents = reactEvents<StageProps>()(FRAME_ELEMENTS.stage.events, {
  asof: 'onAsof',
  'segnavia-controller': 'onSegnaviaController',
  'segnavia-fit': 'onSegnaviaFit',
  'segnavia-frame-mount': 'onSegnaviaFrameMount',
  'segnavia-frame-release': 'onSegnaviaFrameRelease',
  preflight: 'onPreflight',
  fontfailure: 'onFontfailure',
  error: 'onError',
  refusalchange: 'onRefusalchange',
  'segnavia-link-follow': 'onSegnaviaLinkFollow',
})
const thumbnailEvents = reactEvents<ThumbnailProps>()(FRAME_ELEMENTS.thumbnail.events, {
  asof: 'onAsof',
  'segnavia-thumbnail-error': 'onSegnaviaThumbnailError',
})
const paperPickerEvents = reactEvents<PaperPickerProps>()(FRAME_ELEMENTS.paperPicker.events, { change: 'onChange' })
const itemSettingsEvents = reactEvents<ItemSettingsProps>()(FRAME_ELEMENTS.itemSettings.events, {
  'segnavia-fill-select': 'onSegnaviaFillSelect',
  'segnavia-fill-input': 'onSegnaviaFillInput',
})

function element<E extends object, P extends object, Tag extends `segnavia-${string}`>(
  value: Omit<ElementDescriptor<E, P, Tag>, 'events'> & { events: Readonly<Record<string, Extract<keyof P, `on${string}`>>> },
): ElementDescriptor<E, P, Tag> {
  return { ...value, events: invertEvents(value.events) }
}

export const ELEMENTS = {
  player: element<SegnaviaPlayer, PlayerProps, typeof FRAME_ELEMENTS.player.tag>({ ...FRAME_ELEMENTS.player, events: playerEvents }),
  refusal: element<SegnaviaRefusal, RefusalProps, typeof FRAME_ELEMENTS.refusal.tag>({ ...FRAME_ELEMENTS.refusal, events: {} }),
  stage: element<SegnaviaStage, StageProps, typeof FRAME_ELEMENTS.stage.tag>({ ...FRAME_ELEMENTS.stage, events: stageEvents }),
  thumbnail: element<SegnaviaThumbnail, ThumbnailProps, typeof FRAME_ELEMENTS.thumbnail.tag>({
    ...FRAME_ELEMENTS.thumbnail,
    events: thumbnailEvents,
  }),
  image: element<SegnaviaImage, ImageProps, typeof FRAME_ELEMENTS.image.tag>({ ...FRAME_ELEMENTS.image, events: {} }),
  sound: element<SegnaviaSound, SoundProps, typeof FRAME_ELEMENTS.sound.tag>({ ...FRAME_ELEMENTS.sound, events: {} }),
  board: element<SegnaviaBoard, BoardProps, typeof FRAME_ELEMENTS.board.tag>({
    ...FRAME_ELEMENTS.board,
    events: reactEvents<BoardProps>()(FRAME_ELEMENTS.board.events, {
      'segnavia-board-change': 'onSegnaviaBoardChange',
      'segnavia-board-error': 'onSegnaviaBoardError',
      'segnavia-board-icons': 'onSegnaviaBoardIcons',
      'segnavia-board-item-action': 'onSegnaviaBoardItemAction',
      'segnavia-board-names': 'onSegnaviaBoardNames',
      'segnavia-board-open': 'onSegnaviaBoardOpen',
      'segnavia-board-selection': 'onSegnaviaBoardSelection',
      'segnavia-board-view': 'onSegnaviaBoardView',
      'segnavia-link-follow': 'onSegnaviaLinkFollow',
    }),
  }),
  paperPicker: element<SegnaviaPaperPicker, PaperPickerProps, typeof FRAME_ELEMENTS.paperPicker.tag>({
    ...FRAME_ELEMENTS.paperPicker,
    events: paperPickerEvents,
  }),
  itemSettings: element<SegnaviaItemSettings, ItemSettingsProps, typeof FRAME_ELEMENTS.itemSettings.tag>({
    ...FRAME_ELEMENTS.itemSettings,
    events: itemSettingsEvents,
  }),
  page: element<SegnaviaPage, PageProps, typeof FRAME_ELEMENTS.page.tag>({
    ...FRAME_ELEMENTS.page,
    events: reactEvents<PageProps>()(FRAME_ELEMENTS.page.events, {
      asof: 'onAsof',
      ready: 'onReady',
      preflight: 'onPreflight',
      fontfailure: 'onFontfailure',
      error: 'onError',
      composeprogress: 'onComposeprogress',
      'segnavia-link-follow': 'onSegnaviaLinkFollow',
    }),
  }),
  printedPages: element<SegnaviaPrintedPages, PrintedPagesProps, typeof FRAME_ELEMENTS.printedPages.tag>({
    ...FRAME_ELEMENTS.printedPages,
    events: reactEvents<PrintedPagesProps>()(FRAME_ELEMENTS.printedPages.events, {
      page: 'onPage',
      record: 'onRecord',
      asof: 'onAsof',
      preflight: 'onPreflight',
      fontfailure: 'onFontfailure',
      error: 'onError',
      'segnavia-link-follow': 'onSegnaviaLinkFollow',
    }),
  }),
  book: element<SegnaviaBook, BookProps, typeof FRAME_ELEMENTS.book.tag>({
    ...FRAME_ELEMENTS.book,
    events: reactEvents<BookProps>()(FRAME_ELEMENTS.book.events, {
      asof: 'onAsof',
      preflight: 'onPreflight',
      fontfailure: 'onFontfailure',
      ready: 'onReady',
      error: 'onError',
      composeprogress: 'onComposeprogress',
      'segnavia-link-follow': 'onSegnaviaLinkFollow',
    }),
  }),
  paper: element<SegnaviaPaper, PaperProps, typeof FRAME_ELEMENTS.paper.tag>({
    ...FRAME_ELEMENTS.paper,
    events: reactEvents<PaperProps>()(FRAME_ELEMENTS.paper.events, {
      asof: 'onAsof',
      fontfailure: 'onFontfailure',
      error: 'onError',
      change: 'onChange',
      marksomitted: 'onMarksomitted',
      'segnavia-link-follow': 'onSegnaviaLinkFollow',
    }),
  }),
  document: element<SegnaviaDocument, DocumentProps, typeof FRAME_ELEMENTS.document.tag>({
    ...FRAME_ELEMENTS.document,
    events: reactEvents<DocumentProps>()(FRAME_ELEMENTS.document.events, {
      asof: 'onAsof',
      preflight: 'onPreflight',
      fontfailure: 'onFontfailure',
      error: 'onError',
      'segnavia-document-slots': 'onSegnaviaDocumentSlots',
      'segnavia-document-page': 'onSegnaviaDocumentPage',
      'segnavia-document-change': 'onSegnaviaDocumentChange',
    }),
  }),
  play: element<SegnaviaPlay, PlayProps, typeof FRAME_ELEMENTS.play.tag>({
    ...FRAME_ELEMENTS.play,
    events: reactEvents<PlayProps>()(FRAME_ELEMENTS.play.events, {}),
  }),
  step: element<SegnaviaStep, StepProps, typeof FRAME_ELEMENTS.step.tag>({
    ...FRAME_ELEMENTS.step,
    events: reactEvents<StepProps>()(FRAME_ELEMENTS.step.events, {}),
  }),
  track: element<SegnaviaTrack, TrackProps, typeof FRAME_ELEMENTS.track.tag>({
    ...FRAME_ELEMENTS.track,
    events: reactEvents<TrackProps>()(FRAME_ELEMENTS.track.events, {}),
  }),
  counter: element<SegnaviaCounter, CounterProps, typeof FRAME_ELEMENTS.counter.tag>({
    ...FRAME_ELEMENTS.counter,
    events: reactEvents<CounterProps>()(FRAME_ELEMENTS.counter.events, {}),
  }),
  time: element<SegnaviaTime, TimeProps, typeof FRAME_ELEMENTS.time.tag>({
    ...FRAME_ELEMENTS.time,
    events: reactEvents<TimeProps>()(FRAME_ELEMENTS.time.events, {}),
  }),
  mute: element<SegnaviaMute, MuteProps, typeof FRAME_ELEMENTS.mute.tag>({
    ...FRAME_ELEMENTS.mute,
    events: reactEvents<MuteProps>()(FRAME_ELEMENTS.mute.events, {}),
  }),
  captions: element<SegnaviaCaptions, CaptionsProps, typeof FRAME_ELEMENTS.captions.tag>({
    ...FRAME_ELEMENTS.captions,
    events: reactEvents<CaptionsProps>()(FRAME_ELEMENTS.captions.events, {}),
  }),
  caption: element<SegnaviaCaption, CaptionProps, typeof FRAME_ELEMENTS.caption.tag>({
    ...FRAME_ELEMENTS.caption,
    events: reactEvents<CaptionProps>()(FRAME_ELEMENTS.caption.events, {}),
  }),
  notes: element<SegnaviaNotes, NotesProps, typeof FRAME_ELEMENTS.notes.tag>({
    ...FRAME_ELEMENTS.notes,
    events: reactEvents<NotesProps>()(FRAME_ELEMENTS.notes.events, {}),
  }),
  fullscreen: element<SegnaviaFullscreen, FullscreenProps, typeof FRAME_ELEMENTS.fullscreen.tag>({
    ...FRAME_ELEMENTS.fullscreen,
    events: reactEvents<FullscreenProps>()(FRAME_ELEMENTS.fullscreen.events, {}),
  }),
  rail: element<SegnaviaRail, RailProps, typeof FRAME_ELEMENTS.rail.tag>({
    ...FRAME_ELEMENTS.rail,
    events: reactEvents<RailProps>()(FRAME_ELEMENTS.rail.events, {}),
  }),
} as const

export type AnyElementDescriptor = RuntimeElementDescriptor
type DescriptorParts<D> = D extends ElementDescriptor<infer E, infer P, infer Tag> ? { element: E; props: P; tag: Tag } : never
export type ElementFor<D> = DescriptorParts<D>['element']
export type PropsFor<D> = DescriptorParts<D>['props']

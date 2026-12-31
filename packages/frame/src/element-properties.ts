import { HEADLESS_ELEMENTS } from './headless-elements.ts'
import { STYLED_ELEMENTS } from './styled-elements.ts'

export const ITEM_SETTINGS_TAG = 'segnavia-item-settings'

export interface ElementPropertyTable<
  Tag extends `segnavia-${string}` = `segnavia-${string}`,
  Property extends string = string,
  DomEventName extends string = string,
> {
  tag: Tag
  properties: readonly Property[]
  events: readonly DomEventName[]
}

const descriptor = <Tag extends `segnavia-${string}`, Property extends string, DomEventName extends string>(
  tag: Tag,
  properties: readonly Property[],
  events: readonly DomEventName[],
): ElementPropertyTable<Tag, Property, DomEventName> => ({ tag, properties, events })

const controlProperties = ['controller', 'labels'] as const

const AS_OF_INPUTS = ['anchors', 'asOf', 'moment'] as const
// Every element that owns its frames, a thumbnail apart.
const FRAME_REPORTING = ['serveFrame', 'followLinks'] as const
const LINK_FOLLOW = 'segnavia-link-follow'

export const ELEMENT_PROPERTIES = {
  stage: descriptor(
    HEADLESS_ELEMENTS.stage,
    [
      'controller',
      'device',
      'edition',
      'css',
      'cspExtra',
      'forms',
      'fonts',
      'origins',
      'bridgeReadyTimeoutMs',
      'frameTitle',
      'transition',
      'reserve',
      'slots',
      'brands',
      ...AS_OF_INPUTS,
      'profile',
      ...FRAME_REPORTING,
    ],
    [
      'asof',
      'segnavia-controller',
      'segnavia-fit',
      'segnavia-frame-mount',
      'segnavia-frame-release',
      'preflight',
      'fontfailure',
      'error',
      'refusalchange',
      LINK_FOLLOW,
    ],
  ),
  thumbnail: descriptor(
    HEADLESS_ELEMENTS.thumbnail,
    [
      'deck',
      'edition',
      'page',
      'print',
      'index',
      'resolveSlide',
      'base',
      'css',
      'forms',
      'fonts',
      'origins',
      'mountMargin',
      'slots',
      'motifs',
      'brands',
      'placements',
      'designedCover',
      'pageWidths',
      'ratio',
      ...AS_OF_INPUTS,
      'serveFrame',
    ],
    ['asof', 'segnavia-thumbnail-error'],
  ),
  board: descriptor(
    HEADLESS_ELEMENTS.board,
    [
      'board',
      'edition',
      'motifs',
      'placements',
      'pageWidths',
      'fonts',
      'forms',
      'origins',
      ...AS_OF_INPUTS,
      'brands',
      'view',
      'kindIcon',
      'selection',
      'selected',
      'itemActions',
      'labels',
      'liveWidth',
      'revealMaxZoom',
      'resolveItem',
      'itemNames',
      ...FRAME_REPORTING,
    ],
    [
      'segnavia-board-change',
      'segnavia-board-error',
      'segnavia-board-icons',
      'segnavia-board-item-action',
      'segnavia-board-names',
      'segnavia-board-open',
      'segnavia-board-selection',
      'segnavia-board-view',
      LINK_FOLLOW,
    ],
  ),
  boardList: descriptor(
    HEADLESS_ELEMENTS.boardList,
    ['target', 'searchItems', 'labels'],
    ['segnavia-board-search-error', 'segnavia-board-select'],
  ),
  boardToolbar: descriptor(
    HEADLESS_ELEMENTS.boardToolbar,
    ['target', 'list', 'shareable', 'labels'],
    ['segnavia-board-list-toggle', 'segnavia-board-share'],
  ),
  page: descriptor(
    HEADLESS_ELEMENTS.page,
    [
      'page',
      'edition',
      'css',
      'cspExtra',
      'forms',
      'origins',
      'slots',
      'motifs',
      'fonts',
      'brands',
      'alertLabels',
      'newId',
      'placements',
      'pageWidths',
      ...AS_OF_INPUTS,
      'profile',
      ...FRAME_REPORTING,
    ],
    ['asof', 'ready', 'preflight', 'fontfailure', 'error', 'composeprogress', LINK_FOLLOW],
  ),
  printedPages: descriptor(
    HEADLESS_ELEMENTS.printedPages,
    [
      'document',
      'edition',
      'page',
      'recordFor',
      'layout',
      'fit',
      'zoom',
      'composeMargin',
      'keepMargin',
      'reloadDelay',
      'css',
      'cspExtra',
      'origins',
      'slots',
      'motifs',
      'fonts',
      'brands',
      'alertLabels',
      'newId',
      'placements',
      'pageWidths',
      'pageList',
      ...AS_OF_INPUTS,
      'profile',
      ...FRAME_REPORTING,
    ],
    ['page', 'record', 'asof', 'preflight', 'fontfailure', 'error', LINK_FOLLOW],
  ),
  paper: descriptor(
    HEADLESS_ELEMENTS.paper,
    [
      'paper',
      'side',
      'edition',
      'css',
      'cspExtra',
      'forms',
      'origins',
      'slots',
      'motifs',
      'fonts',
      'brands',
      'placements',
      'pageWidths',
      ...AS_OF_INPUTS,
      ...FRAME_REPORTING,
    ],
    ['asof', 'fontfailure', 'error', 'change', 'marksomitted', LINK_FOLLOW],
  ),
  document: descriptor(
    HEADLESS_ELEMENTS.document,
    [
      'edition',
      'css',
      'cspExtra',
      'forms',
      'origins',
      'pages',
      'print',
      'slots',
      'motifs',
      'fonts',
      'brands',
      'placements',
      'pageWidths',
      ...AS_OF_INPUTS,
      'profile',
    ],
    ['asof', 'preflight', 'fontfailure', 'error', 'segnavia-document-slots', 'segnavia-document-page', 'segnavia-document-change'],
  ),
  book: descriptor(
    HEADLESS_ELEMENTS.book,
    ['view', 'fonts', 'motifs', 'placements', 'pageWidths', 'origins', ...AS_OF_INPUTS, 'profile', 'forms', ...FRAME_REPORTING],
    ['asof', 'preflight', 'fontfailure', 'ready', 'error', 'composeprogress', LINK_FOLLOW],
  ),
  image: descriptor(HEADLESS_ELEMENTS.image, ['media', 'src'], []),
  sound: descriptor(HEADLESS_ELEMENTS.sound, ['sound', 'src'], []),
  player: descriptor(
    STYLED_ELEMENTS.player,
    [
      'labels',
      'edition',
      'css',
      'cspExtra',
      'forms',
      'fonts',
      'origins',
      'resolveSlide',
      'watched',
      'placements',
      'transition',
      'slots',
      ...AS_OF_INPUTS,
      ...FRAME_REPORTING,
    ],
    ['segnavia-labels', 'devicechange', LINK_FOLLOW],
  ),
  refusal: descriptor(STYLED_ELEMENTS.refusal, ['refusal', 'labels'], []),
  play: descriptor(STYLED_ELEMENTS.play, controlProperties, []),
  step: descriptor(STYLED_ELEMENTS.step, controlProperties, []),
  track: descriptor(STYLED_ELEMENTS.track, controlProperties, []),
  counter: descriptor(STYLED_ELEMENTS.counter, controlProperties, []),
  time: descriptor(STYLED_ELEMENTS.time, controlProperties, []),
  mute: descriptor(STYLED_ELEMENTS.mute, controlProperties, []),
  captions: descriptor(STYLED_ELEMENTS.captions, controlProperties, []),
  caption: descriptor(STYLED_ELEMENTS.caption, controlProperties, []),
  notes: descriptor(STYLED_ELEMENTS.notes, controlProperties, []),
  device: descriptor(STYLED_ELEMENTS.device, ['labels', 'devices', 'device'], ['change']),
  fullscreen: descriptor(STYLED_ELEMENTS.fullscreen, [...controlProperties, 'targetElement'], []),
  rail: descriptor(STYLED_ELEMENTS.rail, [...controlProperties, 'mountMargin'], []),
  paperPicker: descriptor(STYLED_ELEMENTS.paperPicker, ['value', 'labels'], ['change']),
  itemSettings: descriptor(
    ITEM_SETTINGS_TAG,
    ['declarations', 'fills', 'fill', 'overrides', 'source', 'report', 'labels', 'controls'],
    ['segnavia-fill-select', 'segnavia-fill-input'],
  ),
} as const

export const ELEMENT_PROPERTY_DESCRIPTORS: readonly ElementPropertyTable[] = Object.values(ELEMENT_PROPERTIES)

const scheduled = new WeakSet<object>()

function report(error: unknown): void {
  if ('reportError' in globalThis && typeof globalThis.reportError === 'function') globalThis.reportError(error)
  else
    queueMicrotask(() => {
      throw error
    })
}

function setterNames(element: object): string[] {
  const names = new Set<string>()
  const nativePrototype = globalThis.HTMLElement?.prototype ?? Object.prototype
  for (
    let prototype = Object.getPrototypeOf(element);
    prototype && prototype !== nativePrototype;
    prototype = Object.getPrototypeOf(prototype)
  ) {
    for (const name of Object.getOwnPropertyNames(prototype)) if (Object.getOwnPropertyDescriptor(prototype, name)?.set) names.add(name)
  }
  return [...names]
}

export function upgradeProperties(element: object): void {
  if (scheduled.has(element)) return
  scheduled.add(element)
  queueMicrotask(() => {
    for (const name of setterNames(element)) {
      if (!Object.hasOwn(element, name)) continue
      const value = Reflect.get(element, name)
      if (!Reflect.deleteProperty(element, name)) {
        report(new TypeError(`Could not upgrade the ${name} property.`))
        continue
      }
      try {
        Reflect.set(element, name, value)
      } catch (error) {
        report(error)
      }
    }
  })
}

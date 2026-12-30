import type { FontReferenceInput, PhysicalMargin, TextDirection } from '@segnavia/format'
import type { SanitizeOptions } from '@segnavia/html'
import type { IdmlAnswers } from './conversion-types.ts'

export type {
  IdmlAnswer,
  IdmlAnswers,
  IdmlCandidate,
  IdmlDirectionsAnswer,
  IdmlFindingPage,
  IdmlFindings,
  IdmlInspection,
  IdmlOpenerAnswer,
  IdmlPageUse,
  IdmlPartMarker,
  IdmlPreview,
  IdmlQuestion,
  IdmlStyleAnswer,
  IdmlTitleAnswer,
} from './conversion-types.ts'

export interface IdmlTextNode {
  name: string
  attributes: Record<string, string>
  text?: string
  children: IdmlTextNode[]
  location: string
}

export interface IdmlStyle {
  id: string
  name: string
  kind: 'paragraph' | 'character' | 'object' | 'table' | 'cell'
  basedOn?: string
  properties: Record<string, string>
  location: string
}

export interface IdmlFont {
  family: string
  style?: string
  postscriptName?: string
}

export type IdmlFontMap = (font: IdmlFont) => FontReferenceInput | undefined
export type IdmlAssetMap = (uri: string) => string | undefined
export interface IdmlImportOptions {
  font?: IdmlFontMap
  asset?: IdmlAssetMap
  /** https origins asset markup may use, as `sanitize` takes them. */
  origins?: SanitizeOptions['origins']
  answers?: IdmlAnswers
  newId?: () => string
}

export type IdmlPoint = [number, number]
/** An affine transform, in the order `ItemTransform` writes its six numbers. */
export type IdmlMatrix = [number, number, number, number, number, number]
export interface IdmlBounds {
  left: number
  top: number
  right: number
  bottom: number
}
export interface IdmlPathPoint {
  anchor: IdmlPoint
  left: IdmlPoint
  right: IdmlPoint
}
export interface IdmlPolygon {
  paths: { open: boolean; points: IdmlPathPoint[] }[]
  fill: string
  stroke?: { color: string; weight: number }
  location: string
}
export interface IdmlArtPlacement {
  layer?: string
  bounds: IdmlBounds
  polygons: IdmlPolygon[]
  location: string
}
export interface IdmlFramePlacement {
  layer?: string
  bounds: IdmlBounds
  story: string
  location: string
}
export interface IdmlLinkPlacement {
  layer?: string
  bounds: IdmlBounds
  uri: string
  location: string
}
export interface IdmlUnmappedPlacement {
  layer?: string
  name: string
  location: string
}

/** Type on a path: the story a page item's outline carries. */
export interface IdmlTextPath extends ItemState {
  id: string
  story: string
  /** The `TextPath` element's own attributes. */
  settings: Record<string, string>
  /** The host item's outline and its bounds, where it has one. */
  paths: IdmlPolygon['paths']
  bounds?: IdmlBounds
  strokeWeight: number
  /** What the item's transform does to text set on it. */
  transform: 'rigid' | 'mirrored' | 'scaled'
  location: string
}

export interface ItemState {
  /** The `Self` of the layer the item is on. */
  layer?: string
  /** The item, or a group around it, is switched off. */
  hidden?: boolean
}

export interface IdmlPageItem extends ItemState {
  hidden: boolean
  location: string
}

export interface IdmlCondition {
  id: string
  name: string
  visible: boolean
}

export interface IdmlConditionSet {
  id: string
  name: string
  conditions: { id: string; visible: boolean }[]
}

export interface IdmlLayer {
  id: string
  name: string
  visible: boolean
  printable: boolean
}

export interface IdmlConditional {
  conditions: IdmlCondition[]
  conditionSets: IdmlConditionSet[]
  layers: IdmlLayer[]
}

export interface IdmlSwatch {
  id: string
  name: string
  model: 'rgb' | 'cmyk' | 'spot' | 'named'
  values?: number[]
}

export interface IdmlFramePreference {
  columns: number
  gutter: number
  location?: string
}

export interface IdmlStory {
  id: string
  part: string
  direction?: TextDirection
  root?: IdmlTextNode
  frame?: IdmlFramePreference
}

export interface IdmlAnchoredFrame {
  layer?: string
  hidden?: boolean
  story: string
  location: string
  width?: number | undefined
  position: string
  anchorYoffset?: number
  fill?: string
  stroke?: { color: string; weight: number }
  corners?: {
    topLeft?: number | undefined
    topRight?: number | undefined
    bottomLeft?: number | undefined
    bottomRight?: number | undefined
  }
}

export interface IdmlTextVariable {
  id: string
  name: string
  type: string
  appliedCharacterStyle?: string
  searchStrategy?: string
  location: string
}

export interface IdmlDocumentPreferences {
  pageWidth: number
  pageHeight: number
  facingPages: boolean
  binding: 'left-to-right' | 'right-to-left'
  margin: PhysicalMargin
}
export interface IdmlPage {
  id: string
  name: string
  appliedMaster?: string
  showMasterItems?: boolean
  /** The page changes a master item on itself. */
  overridesMaster?: boolean
  stories: string[]
  side?: 'left' | 'right' | 'single'
  bodyFrames?: IdmlFramePlacement[]
  art?: IdmlArtPlacement[]
  links?: IdmlLinkPlacement[]
  unmapped?: IdmlUnmappedPlacement[]
  textPaths?: IdmlTextPath[]
}
export interface IdmlSection {
  id: string
  name: string
  pageStart: string
  /** False where the section restarts the page count. */
  continueNumbering?: boolean
  pageNumberStart?: number
  pageNumberStyle?: string
  /** The prefix the section prints before its page numbers. */
  prefix?: string
}
export interface IdmlSpread {
  id: string
  pages: IdmlPage[]
}
export interface IdmlMasterFrame {
  layer?: string
  id: string
  story: string
  bounds: { left: number; top: number; width: number; height: number }
}
export interface IdmlMasterPage extends IdmlPage {
  margin: PhysicalMargin
  frames: IdmlMasterFrame[]
}
export interface IdmlMasterSpread {
  id: string
  name: string
  basedOn?: string
  showMasterItems?: boolean
  pages: IdmlMasterPage[]
  unmappedItems: { type: string; id: string }[]
}

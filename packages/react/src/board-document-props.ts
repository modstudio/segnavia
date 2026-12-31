import type {
  AsOfDay,
  BoardChangeDetail,
  BoardErrorDetail,
  BoardItemActionDetail,
  BoardOpenDetail,
  BoardSelectionDetail,
  BoardViewDetail,
  DocumentInput,
  FontFailureDetail,
  LinkFollowDetail,
  PreflightReport,
  PrintInput,
  SegnaviaBoard,
  SegnaviaDocument,
} from '@segnavia/frame'
import type { FormsOption } from '@segnavia/frame/bridge'
import type { CustomEventProp, ElementProps, ErrorEventProp } from './element-props.ts'

export interface BoardProps extends ElementProps<SegnaviaBoard> {
  forms?: FormsOption
  edition?: string
  board?: SegnaviaBoard['board']
  motifs?: SegnaviaBoard['motifs']
  placements?: SegnaviaBoard['placements']
  pageWidths?: SegnaviaBoard['pageWidths']
  fonts?: SegnaviaBoard['fonts']
  origins?: SegnaviaBoard['origins']
  anchors?: SegnaviaBoard['anchors']
  asOf?: SegnaviaBoard['asOf']
  moment?: SegnaviaBoard['moment']
  brands?: SegnaviaBoard['brands']
  view?: SegnaviaBoard['view']
  kindIcon?: SegnaviaBoard['kindIcon']
  selection?: SegnaviaBoard['selection']
  selected?: SegnaviaBoard['selected']
  itemActions?: SegnaviaBoard['itemActions']
  labels?: SegnaviaBoard['labels']
  liveWidth?: SegnaviaBoard['liveWidth']
  revealMaxZoom?: SegnaviaBoard['revealMaxZoom']
  resolveItem?: SegnaviaBoard['resolveItem']
  itemNames?: SegnaviaBoard['itemNames']
  serveFrame?: SegnaviaBoard['serveFrame']
  followLinks?: SegnaviaBoard['followLinks']
  onSegnaviaLinkFollow?: CustomEventProp<LinkFollowDetail>
  onSegnaviaBoardChange?: CustomEventProp<BoardChangeDetail>
  onSegnaviaBoardError?: CustomEventProp<BoardErrorDetail>
  onSegnaviaBoardIcons?: CustomEventProp
  onSegnaviaBoardItemAction?: CustomEventProp<BoardItemActionDetail>
  onSegnaviaBoardNames?: CustomEventProp
  onSegnaviaBoardOpen?: CustomEventProp<BoardOpenDetail>
  onSegnaviaBoardSelection?: CustomEventProp<BoardSelectionDetail>
  onSegnaviaBoardView?: CustomEventProp<BoardViewDetail>
}

export interface DocumentProps extends Omit<ElementProps<SegnaviaDocument>, 'onError'> {
  edition?: string
  pages?: DocumentInput[]
  print?: PrintInput | null
  css?: string
  cspExtra?: string
  forms?: FormsOption
  origins?: SegnaviaDocument['origins']
  slots?: SegnaviaDocument['slots']
  motifs?: SegnaviaDocument['motifs']
  fonts?: SegnaviaDocument['fonts']
  brands?: SegnaviaDocument['brands']
  placements?: SegnaviaDocument['placements']
  anchors?: SegnaviaDocument['anchors']
  asOf?: SegnaviaDocument['asOf']
  moment?: SegnaviaDocument['moment']
  onAsof?: CustomEventProp<AsOfDay>
  profile?: SegnaviaDocument['profile']
  onPreflight?: CustomEventProp<PreflightReport>
  onFontfailure?: CustomEventProp<FontFailureDetail>
  onError?: ErrorEventProp
  onSegnaviaDocumentSlots?: CustomEventProp<null>
  onSegnaviaDocumentPage?: CustomEventProp<{ index: number }>
  onSegnaviaDocumentChange?: CustomEventProp<null>
  pageWidths?: SegnaviaDocument['pageWidths']
  unstyled?: boolean
}

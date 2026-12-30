// Which parent-page region a master frame belongs to, and where that region's
// box sits on the page. Frames are positioned relative to the box, so the table
// mirrors the boxes the layout gives each region edge.
import type { RegionEdge } from '@segnavia/format'
import type { IdmlMasterFrame, IdmlMasterPage } from './types.ts'

export type PageSide = 'left' | 'right'

export interface MasterSheet {
  width: number
  height: number
  margin: IdmlMasterPage['margin']
  side: PageSide
}

export interface MasterRegion {
  name: 'head' | 'foot' | 'inside' | 'outside'
  edge: RegionEdge
  holds(frame: IdmlMasterFrame['bounds'], sheet: MasterSheet): boolean
  box(sheet: MasterSheet): { left: number; right: number; top: number }
}

// The binding side of a left-hand page is its physical right, and the reverse.
function column(sheet: MasterSheet, place: 'inside' | 'outside'): PageSide {
  if (place === 'outside') return sheet.side
  return sheet.side === 'left' ? 'right' : 'left'
}

function sideRegion(name: 'inside' | 'outside', edge: RegionEdge): MasterRegion {
  return {
    name,
    edge,
    holds: (frame, sheet) =>
      column(sheet, name) === 'left' ? frame.left + frame.width <= sheet.margin.left : frame.left >= sheet.width - sheet.margin.right,
    box: (sheet) =>
      column(sheet, name) === 'left'
        ? { left: 0, right: sheet.margin.left, top: sheet.margin.top }
        : { left: sheet.width - sheet.margin.right, right: sheet.width, top: sheet.margin.top },
  }
}

const textColumn = (sheet: MasterSheet, top: number) => ({ left: sheet.margin.left, right: sheet.width - sheet.margin.right, top })

// In the order they claim a frame: a corner frame belongs to the head or foot.
export const MASTER_REGIONS: readonly MasterRegion[] = [
  {
    name: 'head',
    edge: 'blockStart',
    holds: (frame, sheet) => frame.top + frame.height <= sheet.margin.top,
    box: (sheet) => textColumn(sheet, 0),
  },
  {
    name: 'foot',
    edge: 'blockEnd',
    holds: (frame, sheet) => frame.top >= sheet.height - sheet.margin.bottom,
    box: (sheet) => textColumn(sheet, sheet.height - sheet.margin.bottom),
  },
  sideRegion('inside', 'inlineStart'),
  sideRegion('outside', 'inlineEnd'),
]

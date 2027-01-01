import {
  type Imposition,
  type ImpositionPlacement,
  impose,
  type PiecePress,
  type Print,
  paperPixels,
  printedPagePlacementLayout,
  printedPagePrint,
  printedPageViewport,
  sharedImpositionPress,
} from '@segnavia/format'
import { printedPageDirection } from '@segnavia/html'
import { appendPaperMarks } from './paper-marks.ts'
import { buildPrintedPagesDom, type ComposePrintedPaperOptions, composePrintedPaper, type PrintedPaperState } from './printed-pages-dom.ts'
import type { PreparedPrintedPages } from './printed-pages-load.ts'
import type { PrintedPagesLayout } from './printed-pages-policy.ts'

export interface PrintedSheetCellLayout {
  page: number
  placement: ImpositionPlacement
  frame: { x: number; y: number; width: number; height: number }
  piece: { width: number; height: number }
}

export interface PrintedSheetSlotLayout {
  slot: number
  sheet: number
  side: 'front' | 'back'
  cells: PrintedSheetCellLayout[]
}

export interface PrintedSheetLayout {
  sheetCount: number
  paper: { width: number; height: number }
  viewport: { width: number; height: number }
  slots: PrintedSheetSlotLayout[]
}

export interface PrintedSheetState extends PrintedPaperState {
  sheet: number
  side: 'front' | 'back'
  cells: PrintedPaperState[]
}

export function printedPagesSheetLayout(imposition: Imposition, pageCount: number, print: Print, press: PiecePress): PrintedSheetLayout {
  const imposed = impose(imposition, pageCount, press)
  const sides = (['front', 'back'] as const).slice(0, imposed.sides)
  const slots = Array.from({ length: imposed.papers }, (_, sheet) =>
    sides.map((side) => ({
      slot: sheet * imposed.sides + sides.indexOf(side) + 1,
      sheet: sheet + 1,
      side,
      cells: imposed.placements
        .filter((placement) => placement.paper === sheet && placement.side === side)
        .map((placement) => {
          const layout = printedPagePlacementLayout(print, placement)
          return {
            page: placement.page + 1,
            placement,
            frame: layout.paper,
            piece: layout.piece,
          }
        }),
    })),
  ).flat()
  return {
    sheetCount: imposed.papers,
    paper: imposed.paper,
    viewport: { width: paperPixels(imposed.paper.width), height: paperPixels(imposed.paper.height) },
    slots,
  }
}

function positionCell(cell: HTMLElement, layout: PrintedSheetCellLayout): void {
  const { bleedBox } = layout.placement
  cell.style.left = `${String(paperPixels(bleedBox.x))}px`
  cell.style.top = `${String(paperPixels(bleedBox.y))}px`
  cell.style.width = `${String(paperPixels(bleedBox.width))}px`
  cell.style.height = `${String(paperPixels(bleedBox.height))}px`
}

export function buildPrintedSheetsDom(
  host: HTMLElement,
  layout: PrintedSheetLayout,
  imposition: Imposition,
  press: PiecePress,
): Map<number, PrintedSheetState> {
  const states = new Map<number, PrintedSheetState>()
  host.replaceChildren()
  host.dir = imposition.dir
  for (const sheet of layout.slots) {
    const outer = document.createElement('div')
    outer.className = 'segnavia-printed-pages__spread'
    const slot = document.createElement('div')
    slot.className = 'segnavia-printed-pages__spread-content segnavia-printed-pages__paper'
    slot.setAttribute('part', 'sheet')
    slot.dataset['slot'] = String(sheet.slot)
    slot.dataset['sheet'] = String(sheet.sheet)
    slot.dataset['side'] = sheet.side
    slot.dir = 'ltr'
    slot.style.inlineSize = `${String(layout.viewport.width)}px`
    slot.style.blockSize = `${String(layout.viewport.height)}px`
    const cells = sheet.cells.map((item) => {
      const cell = document.createElement('div')
      cell.className = 'segnavia-printed-pages__cell'
      cell.setAttribute('part', 'cell')
      cell.dataset['page'] = String(item.page)
      positionCell(cell, item)
      slot.append(cell)
      return {
        page: item.page,
        slot: cell,
        frame: {
          x: paperPixels(item.frame.x - item.placement.bleedBox.x),
          y: paperPixels(item.frame.y - item.placement.bleedBox.y),
          width: item.piece.width,
          height: item.piece.height,
        },
      }
    })
    appendPaperMarks(slot, imposition, press, sheet.side, layout.paper)
    outer.append(slot)
    host.append(outer)
    states.set(sheet.slot, { page: sheet.slot, sheet: sheet.sheet, side: sheet.side, slot, cells })
  }
  return states
}

export function sheetFrameState(states: Iterable<PrintedSheetState>): PrintedPaperState[] {
  return [...states].flatMap((state) => state.cells)
}

function printedFrameStates(papers: Iterable<PrintedPaperState>, sheets: Iterable<PrintedSheetState> | undefined): PrintedPaperState[] {
  return sheets ? sheetFrameState(sheets) : [...papers]
}

export function clearPendingPrintedFrames(papers: Iterable<PrintedPaperState>, sheets: Iterable<PrintedSheetState> | undefined): void {
  for (const state of printedFrameStates(papers, sheets)) {
    state.pending?.remove()
    state.pending = undefined
    state.pendingDocument = undefined
  }
}

export function sheetSlotForPage(states: Iterable<PrintedSheetState>, page: number): number | undefined {
  return [...states].find((state) => state.cells.some((cell) => cell.page === page))?.page
}

export function viewSlotForPage(sheets: Map<number, PrintedSheetState> | undefined, page: number): number | undefined {
  return sheets ? sheetSlotForPage(sheets.values(), page) : page
}

export function sheetPage(states: Map<number, PrintedSheetState>, slot: number): number | undefined {
  return states.get(slot)?.cells[0]?.page
}

export function printedPagesRecordPage(count: number, recordFor: (page: number) => string | undefined, id: string): number {
  for (let page = 1; page <= count; page++) if (recordFor(page) === id) return page
  throw new RangeError(
    `Cannot go to record ${JSON.stringify(id)} because it is unmapped; change recordFor or request a mapped record to clear this refusal.`,
  )
}

export interface PrintedPagesView {
  geometry: string
  papers: Map<number, PrintedPaperState>
  sheets: Map<number, PrintedSheetState> | undefined
  sheetCount: number
  compose(slot: number): void
}

interface PrintedPagesViewOptions {
  generation: number
  currentGeometry: string | undefined
  current: { papers: Map<number, PrintedPaperState>; sheets: Map<number, PrintedSheetState> | undefined }
  layout: PrintedPagesLayout
  compose: ComposePrintedPaperOptions
}

export function buildPrintedPagesView(
  host: HTMLElement,
  prepared: PreparedPrintedPages,
  options: PrintedPagesViewOptions,
): PrintedPagesView {
  const imposition = prepared.page.imposition
  const press = sharedImpositionPress([prepared.page])
  const print = printedPagePrint(prepared.page)
  const sheetsLayout = imposition ? printedPagesSheetLayout(imposition, prepared.count, print, press) : undefined
  const viewport = sheetsLayout?.viewport ?? printedPageViewport(prepared.page)
  const direction = printedPageDirection(prepared.page)
  const imposedGeometry = imposition ? { imposition, print, press } : undefined
  const geometry = [prepared.count, direction, viewport.width, viewport.height, options.layout, JSON.stringify(imposedGeometry)].join(':')
  let sheets: Map<number, PrintedSheetState> | undefined
  let papers: Map<number, PrintedPaperState>
  if (geometry === options.currentGeometry) {
    papers = options.current.papers
    sheets = options.current.sheets
  } else if (sheetsLayout && imposition) {
    sheets = buildPrintedSheetsDom(host, sheetsLayout, imposition, press)
    papers = sheets
  } else {
    papers = buildPrintedPagesDom(host, prepared.count, direction, viewport, options.layout)
  }
  const compose = (slot: number) => {
    const states = sheets?.get(slot)?.cells ?? [papers.get(slot)].filter((state) => state !== undefined)
    for (const state of states) composePrintedPaper(state, prepared, state.page, options.generation, options.compose)
  }
  return { geometry, papers, sheets, sheetCount: sheetsLayout?.sheetCount ?? prepared.count, compose }
}

export function printedFrameState(
  papers: Iterable<PrintedPaperState>,
  sheets: Iterable<PrintedSheetState> | undefined,
  source: MessageEventSource | null,
): PrintedPaperState | undefined {
  const states = printedFrameStates(papers, sheets)
  return states.find((item) => item.pending?.contentWindow === source || item.shown?.contentWindow === source)
}

export function releasePrintedPagesOutside(
  papers: Iterable<PrintedPaperState>,
  sheets: Map<number, PrintedSheetState> | undefined,
  keep: ReadonlySet<number>,
): void {
  for (const paper of papers) {
    if (keep.has(paper.page)) continue
    const states = sheets?.get(paper.page)?.cells ?? [paper]
    clearPendingPrintedFrames(states, undefined)
    for (const state of states) {
      state.shown?.remove()
      state.shown = undefined
      state.document = undefined
      state.identity = undefined
    }
  }
}

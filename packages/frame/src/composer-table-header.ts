import { embedFunction } from '@segnavia/html'

export interface TableCellGeometry {
  colSpan: number
  rowSpan: number
  size: number
}

export interface TableColumnMeasure {
  span: number
  size: number
}

export interface TableGridGeometry {
  borderCollapse: 'collapse' | 'separate'
  borderSpacing: number
  columns: readonly TableColumnMeasure[]
  rows: readonly (readonly TableCellGeometry[])[]
}

export interface HeaderStyle {
  blockSize: string
  getPropertyValue(name: string): string
  height: string
  inlineSize: string
  setProperty(name: string, value: string): void
  tableLayout: string
}

export interface HeaderRect {
  left: number
  right: number
  width: number
}

export interface HeaderElement {
  readonly children: ArrayLike<HeaderElement>
  readonly ownerDocument: { createElement(tagName: string): HeaderElement }
  readonly style: HeaderStyle
  readonly tagName: string
  append(...children: HeaderElement[]): void
  cloneNode(deep?: boolean): HeaderElement
  getAttribute(name: string): string | null
  getBoundingClientRect(): HeaderRect
  insertBefore(child: HeaderElement, before: HeaderElement | null): void
  querySelectorAll(selector: string): ArrayLike<HeaderElement>
  removeAttribute(name: string): void
  replaceChildren(...children: HeaderElement[]): void
  setAttribute(name: string, value: string): void
}

export interface HeaderComputedStyle {
  readonly [index: number]: string | undefined
  readonly borderCollapse: string
  readonly borderSpacing: string
  readonly length: number
  getPropertyValue(name: string): string
}

export type HeaderComputedStyleFor = (element: HeaderElement) => HeaderComputedStyle

interface SpannedCell extends TableCellGeometry {
  column: number
}

function spannedCells(rows: TableGridGeometry['rows']): { cells: SpannedCell[]; count: number } {
  const occupied: number[] = []
  const cells: SpannedCell[] = []
  let count = 0
  for (const row of rows) {
    let column = 0
    for (const cell of row) {
      while ((occupied[column] ?? 0) > 0) column += 1
      const colSpan = Math.max(1, cell.colSpan)
      const rowSpan = Math.max(1, cell.rowSpan)
      cells.push({ ...cell, colSpan, rowSpan, column })
      for (let index = column; index < column + colSpan; index += 1) occupied[index] = Math.max(occupied[index] ?? 0, rowSpan)
      column += colSpan
      count = Math.max(count, column)
    }
    for (let index = 0; index < occupied.length; index += 1) occupied[index] = Math.max(0, (occupied[index] ?? 0) - 1)
    count = Math.max(count, occupied.length)
  }
  return { cells, count }
}

interface ColumnRangeSize {
  start: number
  end: number
  size: number
}

// A measured box that covers several grid columns also covers the border spacing between them.
function spannedSize(size: number, span: number, geometry: TableGridGeometry): number {
  return size - (geometry.borderCollapse === 'separate' ? geometry.borderSpacing * (span - 1) : 0)
}

// Author columns are measured boxes too, but they place only when their spans account for the whole grid.
function columnRangeSizes(geometry: TableGridGeometry, count: number): ColumnRangeSize[] {
  const spans = geometry.columns.map((column) => Math.max(1, column.span))
  if (spans.reduce((total, span) => total + span, 0) !== count) return []
  let start = 0
  return geometry.columns.map((column, index) => {
    const span = spans[index] ?? 1
    const range = { start, end: start + span, size: spannedSize(column.size, span, geometry) }
    start += span
    return range
  })
}

// Every measured cell and column fixes the distance between two grid boundaries; boundaries resolve outward
// from the table's start edge, so a spanned box is never divided evenly among the columns it covers.
export function tableColumnSizes(geometry: TableGridGeometry): (number | undefined)[] {
  const grid = spannedCells(geometry.rows)
  const boundaries: (number | undefined)[] = Array.from({ length: grid.count + 1 })
  boundaries[0] = 0
  const constraints = [
    ...columnRangeSizes(geometry, grid.count),
    ...grid.cells.map((cell) => ({
      start: cell.column,
      end: cell.column + cell.colSpan,
      size: spannedSize(cell.size, cell.colSpan, geometry),
    })),
  ]
  let changed = true
  while (changed) {
    changed = false
    for (const constraint of constraints) {
      if (!Number.isFinite(constraint.size) || constraint.size <= 0) continue
      const start = boundaries[constraint.start]
      const end = boundaries[constraint.end]
      if (start !== undefined && end === undefined) {
        boundaries[constraint.end] = start + constraint.size
        changed = true
      } else if (end !== undefined && start === undefined) {
        boundaries[constraint.start] = end - constraint.size
        changed = true
      }
    }
  }
  return Array.from({ length: grid.count }, (_, index) => {
    const start = boundaries[index]
    const end = boundaries[index + 1]
    return start === undefined || end === undefined || end <= start ? undefined : end - start
  })
}

function elementChildren(element: HeaderElement): HeaderElement[] {
  return Array.from(element.children)
}

function copyOwnStyle(source: HeaderElement, clone: HeaderElement, computedStyle: HeaderComputedStyleFor): void {
  const style = computedStyle(source)
  for (const name of Array.from({ length: style.length }, (_, index) => style[index])) {
    if (name) clone.style.setProperty(name, style.getPropertyValue(name))
  }
}

// The clone is a full copy of its source here, so their children pair by position.
function copyResolvedStyles(source: HeaderElement, clone: HeaderElement, computedStyle: HeaderComputedStyleFor): void {
  copyOwnStyle(source, clone, computedStyle)
  const sources = elementChildren(source)
  const clones = elementChildren(clone)
  for (let index = 0; index < sources.length; index += 1) {
    const sourceChild = sources[index]
    const cloneChild = clones[index]
    if (sourceChild && cloneChild) copyResolvedStyles(sourceChild, cloneChild, computedStyle)
  }
}

function cellGeometry(cell: HeaderElement): TableCellGeometry {
  return {
    colSpan: Number(cell.getAttribute('colspan') ?? 1),
    rowSpan: Number(cell.getAttribute('rowspan') ?? 1),
    size: cell.getBoundingClientRect().width,
  }
}

function ownRows(table: HeaderElement): HeaderElement[] {
  return elementChildren(table).flatMap((child) => {
    if (child.tagName === 'TR') return [child]
    const section = child.tagName === 'THEAD' || child.tagName === 'TBODY' || child.tagName === 'TFOOT'
    return section ? elementChildren(child).filter((row) => row.tagName === 'TR') : []
  })
}

function ownColumns(table: HeaderElement): HeaderElement[] {
  return elementChildren(table).flatMap((child) => {
    if (child.tagName === 'COL') return [child]
    return child.tagName === 'COLGROUP' ? elementChildren(child).filter((column) => column.tagName === 'COL') : []
  })
}

function measuredTableGeometry(table: HeaderElement, computedStyle: HeaderComputedStyleFor): TableGridGeometry {
  const tableStyle = computedStyle(table)
  const rows = ownRows(table).map((row) =>
    elementChildren(row)
      .filter((cell) => cell.tagName === 'TD' || cell.tagName === 'TH')
      .map((cell) => cellGeometry(cell)),
  )
  const columns = ownColumns(table).map((column) => ({
    span: Number(column.getAttribute('span') ?? 1),
    size: column.getBoundingClientRect().width,
  }))
  return {
    borderCollapse: tableStyle.borderCollapse === 'collapse' ? 'collapse' : 'separate',
    borderSpacing: Number.isFinite(Number.parseFloat(tableStyle.borderSpacing)) ? Number.parseFloat(tableStyle.borderSpacing) : 0,
    columns,
    rows,
  }
}

function stripIds(root: HeaderElement): void {
  root.removeAttribute('id')
  const ids = root.querySelectorAll('[id]')
  for (const element of Array.from(ids)) element.removeAttribute('id')
}

function headerParts(table: HeaderElement): HeaderElement[] {
  return elementChildren(table).filter((child) => child.tagName === 'CAPTION' || child.tagName === 'COLGROUP' || child.tagName === 'THEAD')
}

function expandedColumns(sourceGroup: HeaderElement, cloneGroup: HeaderElement, computedStyle: HeaderComputedStyleFor): HeaderElement[] {
  const columns: HeaderElement[] = []
  const sources = elementChildren(sourceGroup).filter((child) => child.tagName === 'COL')
  for (const source of sources) {
    const span = Math.max(1, Number(source.getAttribute('span') ?? 1))
    for (let index = 0; index < span; index += 1) {
      const clone = source.cloneNode(false)
      clone.removeAttribute('span')
      copyResolvedStyles(source, clone, computedStyle)
      cloneGroup.append(clone)
      columns.push(clone)
    }
  }
  return columns
}

// The held header is the table element with copies of its caption, column groups and header group, each styled
// from its own original. Column groups are copied empty because their columns are rebuilt one per grid column.
function heldHeaderParts(table: HeaderElement, computedStyle: HeaderComputedStyleFor): HeaderElement {
  const held = table.cloneNode(false)
  copyOwnStyle(table, held, computedStyle)
  for (const source of headerParts(table)) {
    const part = source.cloneNode(source.tagName !== 'COLGROUP')
    copyResolvedStyles(source, part, computedStyle)
    held.append(part)
  }
  held.style.blockSize = 'auto'
  held.style.height = 'auto'
  held.style.tableLayout = 'fixed'
  return held
}

function heldColumns(table: HeaderElement, held: HeaderElement, computedStyle: HeaderComputedStyleFor, count: number): HeaderElement[] {
  const sourceGroups = headerParts(table).filter((part) => part.tagName === 'COLGROUP')
  let cloneGroups = elementChildren(held).filter((part) => part.tagName === 'COLGROUP')
  if (cloneGroups.length === 0) {
    const group = table.ownerDocument.createElement('colgroup')
    const thead = elementChildren(held).find((part) => part.tagName === 'THEAD')
    held.insertBefore(group, thead ?? null)
    cloneGroups = [group]
  }
  const columns = cloneGroups.flatMap((group, index) => {
    const source = sourceGroups[index]
    return source ? expandedColumns(source, group, computedStyle) : []
  })
  while (columns.length < count) {
    const column = table.ownerDocument.createElement('col')
    cloneGroups.at(-1)?.append(column)
    columns.push(column)
  }
  return columns
}

export function tableHeaderSnapshot(table: HeaderElement, computedStyle: HeaderComputedStyleFor): HeaderElement {
  const held = heldHeaderParts(table, computedStyle)
  const sizes = tableColumnSizes(measuredTableGeometry(table, computedStyle))
  const columns = heldColumns(table, held, computedStyle, sizes.length)
  const unresolved: number[] = []
  for (let index = 0; index < sizes.length; index += 1) {
    const size = sizes[index]
    const column = columns[index]
    if (size === undefined) unresolved.push(index + 1)
    else if (column) column.style.inlineSize = `${String(size)}px`
  }
  if (unresolved.length > 0) {
    const name = table.getAttribute('id') ?? table.getAttribute('aria-label') ?? 'unnamed table'
    held.setAttribute('data-segnavia-table-header-note', `${name}: unresolved columns ${unresolved.join(', ')}`)
  }
  stripIds(held)
  return held
}

// Each name is written out because a minified bundle renames the functions themselves.
export function embeddedComposerTableHeaderFunctions(): string {
  return [
    embedFunction('spannedCells', spannedCells),
    embedFunction('spannedSize', spannedSize),
    embedFunction('columnRangeSizes', columnRangeSizes),
    embedFunction('tableColumnSizes', tableColumnSizes),
    embedFunction('elementChildren', elementChildren),
    embedFunction('copyOwnStyle', copyOwnStyle),
    embedFunction('copyResolvedStyles', copyResolvedStyles),
    embedFunction('cellGeometry', cellGeometry),
    embedFunction('ownRows', ownRows),
    embedFunction('ownColumns', ownColumns),
    embedFunction('measuredTableGeometry', measuredTableGeometry),
    embedFunction('stripIds', stripIds),
    embedFunction('headerParts', headerParts),
    embedFunction('expandedColumns', expandedColumns),
    embedFunction('heldHeaderParts', heldHeaderParts),
    embedFunction('heldColumns', heldColumns),
    embedFunction('tableHeaderSnapshot', tableHeaderSnapshot),
  ].join('\n')
}

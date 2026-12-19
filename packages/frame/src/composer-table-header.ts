import { embedFunction } from '@segnavia/html'

export interface TableHeaderCellGeometry {
  colSpan: number
  rowSpan: number
  start: number
  end: number
}

export interface TableHeaderColumnGeometry {
  span: number
  size: number
}

export interface TableColumnGeometry {
  borderCollapse: 'collapse' | 'separate'
  borderSpacing: number
  columns: readonly TableHeaderColumnGeometry[]
  direction: 'ltr' | 'rtl'
  rows: readonly (readonly TableHeaderCellGeometry[])[]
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
  readonly ownerDocument: unknown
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
  readonly direction: string
  readonly length: number
  getPropertyValue(name: string): string
}

export type HeaderComputedStyleFor = (element: HeaderElement) => HeaderComputedStyle
export type HeaderElementCreator = (this: unknown, tagName: string) => HeaderElement

interface SpannedCell extends TableHeaderCellGeometry {
  column: number
}

function spannedCells(rows: TableColumnGeometry['rows']): { cells: SpannedCell[]; count: number } {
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

function directColumnSizes(columns: TableColumnGeometry['columns'], count: number): number[] | undefined {
  if (columns.reduce((total, column) => total + Math.max(1, column.span), 0) !== count) return undefined
  const sizes: number[] = []
  for (const column of columns) {
    const span = Math.max(1, column.span)
    const size = column.size / span
    if (!Number.isFinite(size) || size <= 0) return undefined
    for (let index = 0; index < span; index += 1) sizes.push(size)
  }
  return sizes
}

export function tableColumnSizes(geometry: TableColumnGeometry): (number | undefined)[] {
  const grid = spannedCells(geometry.rows)
  const direct = directColumnSizes(geometry.columns, grid.count)
  if (direct) return direct
  const boundaries: (number | undefined)[] = Array.from({ length: grid.count + 1 })
  boundaries[0] = 0
  const constraints = grid.cells.map((cell) => {
    const physicalSize = Math.abs(cell.end - cell.start)
    const spacing = geometry.borderCollapse === 'separate' ? geometry.borderSpacing * (cell.colSpan - 1) : 0
    return { start: cell.column, end: cell.column + cell.colSpan, size: physicalSize - spacing }
  })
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

function copyResolvedStyles(source: HeaderElement, clone: HeaderElement, computedStyle: HeaderComputedStyleFor): void {
  const style = computedStyle(source)
  for (const name of Array.from({ length: style.length }, (_, index) => style[index])) {
    if (name) clone.style.setProperty(name, style.getPropertyValue(name))
  }
  const sources = elementChildren(source)
  const clones = elementChildren(clone)
  for (let index = 0; index < sources.length; index += 1) {
    const sourceChild = sources[index]
    const cloneChild = clones[index]
    if (sourceChild && cloneChild) copyResolvedStyles(sourceChild, cloneChild, computedStyle)
  }
}

function cellGeometry(cell: HeaderElement, direction: 'ltr' | 'rtl'): TableHeaderCellGeometry {
  const rect = cell.getBoundingClientRect()
  return {
    colSpan: Number(cell.getAttribute('colspan') ?? 1),
    rowSpan: Number(cell.getAttribute('rowspan') ?? 1),
    start: direction === 'rtl' ? -rect.right : rect.left,
    end: direction === 'rtl' ? -rect.left : rect.right,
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

function measuredTableGeometry(table: HeaderElement, computedStyle: HeaderComputedStyleFor): TableColumnGeometry {
  const tableStyle = computedStyle(table)
  const direction = tableStyle.direction === 'rtl' ? 'rtl' : 'ltr'
  const rows = ownRows(table).map((row) =>
    elementChildren(row)
      .filter((cell) => cell.tagName === 'TD' || cell.tagName === 'TH')
      .map((cell) => cellGeometry(cell, direction)),
  )
  const columns = ownColumns(table).map((column) => ({
    span: Number(column.getAttribute('span') ?? 1),
    size: column.getBoundingClientRect().width,
  }))
  return {
    borderCollapse: tableStyle.borderCollapse === 'collapse' ? 'collapse' : 'separate',
    borderSpacing: Number.isFinite(Number.parseFloat(tableStyle.borderSpacing)) ? Number.parseFloat(tableStyle.borderSpacing) : 0,
    columns,
    direction,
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
  cloneGroup.replaceChildren()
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

export function tableHeaderSnapshot(
  table: HeaderElement,
  computedStyle: HeaderComputedStyleFor,
  createElement: HeaderElementCreator,
): HeaderElement {
  const held = table.cloneNode(false)
  const sources = headerParts(table)
  for (const source of sources) held.append(source.cloneNode(true))
  copyResolvedStyles(table, held, computedStyle)
  stripIds(held)
  held.style.blockSize = 'auto'
  held.style.height = 'auto'
  held.style.tableLayout = 'fixed'
  const sizes = tableColumnSizes(measuredTableGeometry(table, computedStyle))
  const sourceGroups = sources.filter((part) => part.tagName === 'COLGROUP')
  let cloneGroups = elementChildren(held).filter((part) => part.tagName === 'COLGROUP')
  if (cloneGroups.length === 0) {
    const group = createElement.call(table.ownerDocument, 'colgroup')
    const thead = elementChildren(held).find((part) => part.tagName === 'THEAD')
    held.insertBefore(group, thead ?? null)
    cloneGroups = [group]
  }
  const columns = cloneGroups.flatMap((group, index) => {
    const source = sourceGroups[index]
    return source ? expandedColumns(source, group, computedStyle) : []
  })
  while (columns.length < sizes.length) {
    const column = createElement.call(table.ownerDocument, 'col')
    cloneGroups.at(-1)?.append(column)
    columns.push(column)
  }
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
  return held
}

export function embeddedComposerTableHeaderFunctions(): string {
  return [
    spannedCells,
    directColumnSizes,
    tableColumnSizes,
    elementChildren,
    copyResolvedStyles,
    cellGeometry,
    ownRows,
    ownColumns,
    measuredTableGeometry,
    stripIds,
    headerParts,
    expandedColumns,
    tableHeaderSnapshot,
  ]
    .map((fn) => embedFunction(fn.name, fn))
    .join('\n')
}

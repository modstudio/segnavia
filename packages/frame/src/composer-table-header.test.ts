import { describe, expect, test } from 'bun:test'
import {
  type HeaderComputedStyle,
  type HeaderElement,
  type HeaderStyle,
  type TableGridGeometry,
  tableColumnSizes,
  tableHeaderSnapshot,
} from './composer-table-header.ts'

const geometry = (rows: TableGridGeometry['rows'], overrides: Partial<TableGridGeometry> = {}): TableGridGeometry => ({
  borderCollapse: 'collapse',
  borderSpacing: 0,
  columns: [],
  rows,
  ...overrides,
})

const cell = (start: number, end: number, colSpan = 1, rowSpan = 1) => ({ size: end - start, colSpan, rowSpan })

describe('tableColumnSizes', () => {
  test('resolves a colspan grid from the rows that expose its columns', () => {
    expect(
      tableColumnSizes(
        geometry([
          [cell(0, 70, 2), cell(70, 100)],
          [cell(0, 30), cell(30, 70), cell(70, 100)],
        ]),
      ),
    ).toEqual([30, 40, 30])
  })

  test('keeps rowspan slots occupied in following rows', () => {
    expect(
      tableColumnSizes(
        geometry([
          [cell(0, 25, 1, 2), cell(25, 100, 2)],
          [cell(25, 60), cell(60, 100)],
        ]),
      ),
    ).toEqual([25, 35, 40])
  })

  test('sizes the columns under a spanning author column from the cells that expose them', () => {
    expect(
      tableColumnSizes(
        geometry([[cell(0, 20), cell(20, 100)]], {
          columns: [{ span: 2, size: 100 }],
        }),
      ),
    ).toEqual([20, 80])
  })

  test('takes single author columns as measured column sizes', () => {
    expect(
      tableColumnSizes(
        geometry([[cell(0, 100, 2)]], {
          columns: [
            { span: 1, size: 35 },
            { span: 1, size: 65 },
          ],
        }),
      ),
    ).toEqual([35, 65])
  })

  test('uses collapsed cell extents as column extents', () => {
    expect(tableColumnSizes(geometry([[cell(0, 42), cell(42, 100)]]))).toEqual([42, 58])
  })

  test('removes internal separated-border spacing from a spanning cell', () => {
    expect(
      tableColumnSizes(
        geometry([[cell(0, 104, 2)], [cell(0, 40), cell(44, 104)]], {
          borderCollapse: 'separate',
          borderSpacing: 4,
        }),
      ),
    ).toEqual([40, 60])
  })

  test('leaves columns unresolved when only their combined span is known', () => {
    expect(tableColumnSizes(geometry([[cell(0, 100, 2)]]))).toEqual([undefined, undefined])
  })
})

class FakeStyle implements HeaderStyle {
  readonly values = new Map<string, string>()

  getPropertyValue(name: string): string {
    return this.values.get(name) ?? ''
  }

  setProperty(name: string, value: string): void {
    this.values.set(name, value)
  }

  set inlineSize(value: string) {
    this.setProperty('inline-size', value)
  }

  set blockSize(value: string) {
    this.setProperty('block-size', value)
  }

  set height(value: string) {
    this.setProperty('height', value)
  }

  set tableLayout(value: string) {
    this.setProperty('table-layout', value)
  }
}

class FakeElement implements HeaderElement {
  readonly attributes = new Map<string, string>()
  readonly children: FakeElement[] = []
  readonly ownerDocument: FakeDocument
  readonly rect: { left: number; right: number; width: number }
  readonly style = new FakeStyle()
  readonly tagName: string

  constructor(tagName: string, ownerDocument: FakeDocument, rect = { left: 0, right: 0, width: 0 }) {
    this.tagName = tagName
    this.ownerDocument = ownerDocument
    this.rect = rect
  }

  append(...children: FakeElement[]): void {
    this.children.push(...children)
  }

  cloneNode(deep: boolean): FakeElement {
    const clone = new FakeElement(this.tagName, this.ownerDocument, this.rect)
    for (const [name, value] of this.attributes) clone.setAttribute(name, value)
    if (deep) clone.append(...this.children.map((child) => child.cloneNode(true)))
    return clone
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null
  }

  getBoundingClientRect(): { left: number; right: number; width: number } {
    return this.rect
  }

  insertBefore(child: FakeElement, before: FakeElement | null): void {
    const index = before ? this.children.indexOf(before) : -1
    if (index < 0) this.children.push(child)
    else this.children.splice(index, 0, child)
  }

  querySelectorAll(selector: string): FakeElement[] {
    const descendants = this.children.flatMap((child) => [child, ...child.querySelectorAll('*')])
    if (selector === '*') return descendants
    if (selector === '[id]') return descendants.filter((child) => child.getAttribute('id') !== null)
    return descendants.filter((child) => child.tagName === selector.toUpperCase())
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name)
  }

  replaceChildren(...children: FakeElement[]): void {
    this.children.splice(0, this.children.length, ...children)
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value)
  }
}

class FakeDocument {
  createElement = (tagName: string): FakeElement => new FakeElement(tagName.toUpperCase(), this)
}

function styled(document: FakeDocument, tag: string, token: string, rect = { left: 0, right: 0, width: 0 }): FakeElement {
  const element = new FakeElement(tag.toUpperCase(), document, rect)
  element.setAttribute('data-style', token)
  return element
}

function fakeComputedStyle(element: HeaderElement): HeaderComputedStyle {
  const token = String(element.getAttribute('data-style'))
  return {
    0: '--copied',
    length: 1,
    borderCollapse: 'collapse',
    borderSpacing: '0px',
    getPropertyValue: () => token,
  }
}

test('the repeated header is a resolved caption, colgroup and thead snapshot', () => {
  const document = new FakeDocument()
  const table = styled(document, 'table', 'table')
  table.setAttribute('id', 'scores')
  const caption = styled(document, 'caption', 'caption')
  const captionText = styled(document, 'span', 'caption-text')
  caption.append(captionText)
  const colgroup = styled(document, 'colgroup', 'colgroup')
  const firstCol = styled(document, 'col', 'first-col', { left: 0, right: 40, width: 40 })
  const secondCol = styled(document, 'col', 'second-col', { left: 40, right: 100, width: 60 })
  colgroup.append(firstCol, secondCol)
  const thead = styled(document, 'thead', 'thead')
  const headRow = styled(document, 'tr', 'head-row')
  const firstHead = styled(document, 'th', 'first-head', { left: 0, right: 40, width: 40 })
  const label = styled(document, 'span', 'label')
  firstHead.append(label)
  const secondHead = styled(document, 'th', 'second-head', { left: 40, right: 100, width: 60 })
  headRow.append(firstHead, secondHead)
  thead.append(headRow)
  const tbody = styled(document, 'tbody', 'tbody')
  const bodyRow = styled(document, 'tr', 'body-row')
  bodyRow.append(
    styled(document, 'td', 'first-body', { left: 0, right: 40, width: 40 }),
    styled(document, 'td', 'second-body', { left: 40, right: 100, width: 60 }),
  )
  tbody.append(bodyRow)
  table.append(caption, colgroup, thead, tbody)
  const snapshot = tableHeaderSnapshot(table, fakeComputedStyle)

  expect(Array.from(snapshot.children).map((child) => child.tagName)).toEqual(['CAPTION', 'COLGROUP', 'THEAD'])
  expect(Array.from(snapshot.querySelectorAll('*')).some((child) => child.tagName === 'TBODY')).toBe(false)
  expect(snapshot.getAttribute('id')).toBeNull()
  expect([snapshot, ...Array.from(snapshot.querySelectorAll('*'))].map((element) => element.style.getPropertyValue('--copied'))).toEqual([
    'table',
    'caption',
    'caption-text',
    'colgroup',
    'first-col',
    'second-col',
    'thead',
    'head-row',
    'first-head',
    'label',
    'second-head',
  ])
  expect(Array.from(snapshot.querySelectorAll('col')).map((column) => column.style.getPropertyValue('inline-size'))).toEqual([
    '40px',
    '60px',
  ])
  expect(snapshot.style.getPropertyValue('table-layout')).toBe('fixed')
  expect(snapshot.style.getPropertyValue('block-size')).toBe('auto')
  expect(snapshot.style.getPropertyValue('height')).toBe('auto')
})

test('a table nested in a body cell does not size the repeated header', () => {
  const document = new FakeDocument()
  const table = styled(document, 'table', 'table')
  const thead = styled(document, 'thead', 'thead')
  const headRow = styled(document, 'tr', 'head-row')
  headRow.append(
    styled(document, 'th', 'first-head', { left: 0, right: 40, width: 40 }),
    styled(document, 'th', 'second-head', { left: 40, right: 100, width: 60 }),
  )
  thead.append(headRow)
  const nested = styled(document, 'table', 'nested')
  const nestedGroup = styled(document, 'colgroup', 'nested-colgroup')
  nestedGroup.append(styled(document, 'col', 'nested-col', { left: 40, right: 100, width: 60 }))
  const nestedRow = styled(document, 'tr', 'nested-row')
  nestedRow.append(
    styled(document, 'td', 'nested-first', { left: 40, right: 45, width: 5 }),
    styled(document, 'td', 'nested-second', { left: 45, right: 50, width: 5 }),
    styled(document, 'td', 'nested-third', { left: 50, right: 100, width: 50 }),
  )
  nested.append(nestedGroup, nestedRow)
  const holder = styled(document, 'td', 'holder', { left: 40, right: 100, width: 60 })
  holder.append(nested)
  const bodyRow = styled(document, 'tr', 'body-row')
  bodyRow.append(styled(document, 'td', 'first-body', { left: 0, right: 40, width: 40 }), holder)
  const tbody = styled(document, 'tbody', 'tbody')
  tbody.append(bodyRow)
  table.append(thead, tbody)
  const snapshot = tableHeaderSnapshot(table, fakeComputedStyle)

  expect(Array.from(snapshot.querySelectorAll('col')).map((column) => column.style.getPropertyValue('inline-size'))).toEqual([
    '40px',
    '60px',
  ])
  expect(snapshot.getAttribute('data-segnavia-table-header-note')).toBeNull()
})

test('a body group before the header group keeps each header element on its own style and drops column ids', () => {
  const document = new FakeDocument()
  const table = styled(document, 'table', 'table')
  const tbody = styled(document, 'tbody', 'tbody')
  tbody.append(styled(document, 'tr', 'body-row'))
  const colgroup = styled(document, 'colgroup', 'colgroup')
  const column = styled(document, 'col', 'col', { left: 0, right: 100, width: 100 })
  column.setAttribute('id', 'author-column')
  colgroup.append(column)
  const thead = styled(document, 'thead', 'thead')
  const headRow = styled(document, 'tr', 'head-row')
  headRow.append(styled(document, 'th', 'head', { left: 0, right: 100, width: 100 }))
  thead.append(headRow)
  table.append(tbody, colgroup, thead)
  const snapshot = tableHeaderSnapshot(table, fakeComputedStyle)

  expect([snapshot, ...Array.from(snapshot.querySelectorAll('*'))].map((element) => element.style.getPropertyValue('--copied'))).toEqual([
    'table',
    'colgroup',
    'col',
    'thead',
    'head-row',
    'head',
  ])
  expect(Array.from(snapshot.querySelectorAll('[id]'))).toEqual([])
})

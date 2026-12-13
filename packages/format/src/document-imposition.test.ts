import { expect, test } from 'bun:test'
import { Document } from './document.ts'
import { printedFromDocument } from './document-lowering.ts'

const printedDocument = {
  type: 'document' as const,
  kind: 'printed' as const,
  print: { paper: { width: 120, height: 120, unit: 'mm' as const } },
  parentPages: [{ type: 'parentPage' as const, name: 'body' }],
  parentRules: [{ parent: 'body' }],
  children: [{ type: 'page' as const, body: { html: '<p>Award</p>' } }],
}

test('a printed Document carries a matching imposition onto its lowered page', () => {
  const document = Document.parse({
    ...printedDocument,
    imposition: { paper: 'a3', columns: 2, rows: 2, cell: { width: 120, height: 120 }, fill: 'repeat' },
  })

  expect(printedFromDocument(document).imposition).toEqual(document.imposition)
})

test("a printed Document refuses a cell that differs from the page's paper", () => {
  expect(() =>
    Document.parse({
      ...printedDocument,
      imposition: { paper: 'a3', columns: 2, rows: 2, cell: { width: 100, height: 120 } },
    }),
  ).toThrow(
    "Page 1 is 120 mm × 120 mm but the imposition's cell is 100 mm × 120 mm. " +
      "Set the cell to the page's paper, or change the page's paper.",
  )
})

test('a non-printed Document refuses the imposition field', () => {
  expect(() =>
    Document.parse({
      type: 'document',
      kind: 'page',
      children: [{ type: 'page', body: { html: '<p>Page</p>' } }],
      imposition: { paper: 'a3', columns: 1, rows: 1, cell: { width: 120, height: 120 } },
    }),
  ).toThrow('root field imposition is not allowed in a page document')
})

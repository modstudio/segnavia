import { expect, test } from 'bun:test'
import { ZodError } from 'zod'
import { Document } from './document.ts'
import { printedFromDocument } from './document-lowering.ts'

function documentError(input: unknown): ZodError {
  const result = Document.safeParse(input)
  expect(result.success).toBe(false)
  if (result.success) throw new Error('expected the document to be refused')
  if (!(result.error instanceof ZodError)) throw new Error('expected a Zod refusal')
  return result.error
}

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

test("a printed Document imposition requires the Document's print.paper", () => {
  const error = documentError({
    ...printedDocument,
    print: undefined,
    imposition: { paper: 'a3', columns: 2, rows: 2, cell: { width: 120, height: 120 } },
  })
  expect(error.issues).toContainEqual({
    code: 'custom',
    path: ['imposition'],
    message: "The imposition needs the Document's print.paper to place its pages; declare print.paper or remove the imposition.",
  })
})

test('printed section papers decide whether an imposition fits', () => {
  const margin = { blockStart: 10, blockEnd: 10, inlineStart: 10, inlineEnd: 10 }
  const sectionedDocument = {
    ...printedDocument,
    print: { paper: 'a4' as const },
    style: {
      pageGeometries: {
        wide: { paper: 'a4' as const, orientation: 'landscape' as const, margin },
        tall: { paper: 'a4' as const, orientation: 'portrait' as const, margin },
      },
    },
    children: [
      { type: 'section' as const, id: 'first', pageGeometry: 'wide', children: [{ type: 'flow' as const, html: '<p>First</p>' }] },
      { type: 'section' as const, id: 'second', pageGeometry: 'tall', children: [{ type: 'flow' as const, html: '<p>Second</p>' }] },
    ],
    imposition: { paper: 'a3' as const, columns: 1, rows: 1, cell: { width: 297, height: 210 } },
  }
  expect(documentError(sectionedDocument).issues).toContainEqual({
    code: 'custom',
    path: ['imposition'],
    message:
      'page 1 geometry 297mm by 210mm and page 2 geometry 210mm by 297mm cannot share one imposition; use the same page ' +
      'geometry, or print without imposition, to clear this refusal.',
  })

  expect(() =>
    Document.parse({
      ...sectionedDocument,
      children: sectionedDocument.children.map((section) => ({ ...section, pageGeometry: 'wide' })),
    }),
  ).not.toThrow()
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

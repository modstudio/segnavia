import { expect, test } from 'bun:test'
import { ZodError } from 'zod'
import { Document } from './document.ts'
import { bookFromDocument } from './document-lowering.ts'

function renameIssues(input: Record<string, unknown>): unknown {
  const result = Document.safeParse(input)
  expect(result.success).toBe(false)
  if (result.success) return
  if (!(result.error instanceof ZodError)) throw new Error('expected a Zod refusal')
  return result.error.issues
}

const bookDocument = (overrides: Record<string, unknown>) => ({
  type: 'document',
  kind: 'book',
  title: 'Book',
  mode: 'continuous',
  children: [{ type: 'section', title: 'One', children: [{ type: 'flow', html: '<p>One</p>' }] }],
  ...overrides,
})

test('lowers root book parentRules', () => {
  const parentRules = [{ parent: 'segnavia:recto' }]
  const document = Document.parse({
    type: 'document',
    kind: 'book',
    title: 'Book',
    mode: 'continuous',
    parentRules,
    children: [{ type: 'section', title: 'One', children: [{ type: 'flow', html: '<p>One</p>' }] }],
  })
  expect(bookFromDocument(document).parentRules).toEqual(parentRules)
})

test('refuses parentRules on a template used by a record', () => {
  expect(() =>
    Document.parse({
      type: 'document',
      kind: 'printed',
      parentRules: [{ parent: 'body' }],
      parentPages: [{ type: 'parentPage', name: 'body' }],
      templates: [
        {
          type: 'template',
          name: 'record',
          html: '<p data-slot-value="name"></p>',
          parentRules: [{ parent: 'body' }],
          slots: [{ key: 'name', label: 'Name', type: 'text' }],
        },
      ],
      children: [{ type: 'record', template: 'record', values: { name: 'Ada' } }],
    }),
  ).toThrow("remove its parentRules because record pages use the document's parent rules, to clear this refusal")
})

test('refuses the renamed document rules field', () => {
  expect(renameIssues(bookDocument({ rules: { every: 'body' } }))).toContainEqual(
    expect.objectContaining({
      path: ['rules'],
      message: 'document field rules was renamed; use parentRules instead to clear this refusal',
    }),
  )
})

test('refuses the renamed template parents field', () => {
  expect(
    renameIssues(bookDocument({ templates: [{ type: 'template', name: 'page', html: '<main></main>', parents: { recto: 'body' } }] })),
  ).toContainEqual(
    expect.objectContaining({
      path: ['templates', 0, 'parents'],
      message: 'template field parents was renamed; use parentRules instead to clear this refusal',
    }),
  )
})

test.each([
  {
    node: { type: 'section', title: 'One', parents: { recto: 'body' }, children: [{ type: 'flow', html: '<p>One</p>' }] },
    path: ['children', 0, 'parents'],
    field: 'section',
  },
  {
    node: { type: 'contents', title: 'Contents', parents: { recto: 'body' } },
    path: ['children', 0, 'parents'],
    field: 'contents',
  },
  {
    node: {
      type: 'part',
      name: 'one',
      parents: { recto: 'body' },
      children: [{ type: 'section', children: [{ type: 'flow', html: '<p>One</p>' }] }],
    },
    path: ['children', 0, 'parents'],
    field: 'part',
  },
] as const)('refuses the renamed parents field on a $field node', ({ node, path, field }) => {
  expect(renameIssues(bookDocument({ children: [node] }))).toContainEqual(
    expect.objectContaining({
      path: [...path],
      message: `${field} field parents was renamed; use parentRules instead to clear this refusal`,
    }),
  )
})

import { describe, expect, test } from 'bun:test'
import { ZodError } from 'zod'
import { Document } from './document.ts'

interface Issue {
  path: PropertyKey[]
  message: string
}

function issues(input: unknown): Issue[] {
  const result = Document.safeParse(input)
  expect(result.success).toBe(false)
  if (result.success) return []
  if (!(result.error instanceof ZodError)) throw new Error('expected a Zod refusal')
  return result.error.issues
}

function hasIssue(found: Issue[], path: PropertyKey[] | undefined, message: string): boolean {
  return found.some(
    (issue) => (path === undefined || JSON.stringify(issue.path) === JSON.stringify(path)) && issue.message.includes(message),
  )
}

const flow = { type: 'flow', title: 'Body', html: '<p>Body</p>' } as const
const book = (overrides: Record<string, unknown> = {}) => ({
  type: 'document',
  kind: 'book',
  title: 'Book',
  mode: 'continuous',
  children: [flow],
  ...overrides,
})

describe('lowered document checks', () => {
  test('maps a printed parent basedOn refusal to the document parent page', () => {
    expect(
      hasIssue(
        issues({
          type: 'document',
          kind: 'printed',
          print: { paper: 'a4' },
          parentPages: [{ type: 'parentPage', name: 'body', basedOn: 'missing' }],
          parentRules: [{ parent: 'body' }],
          children: [{ type: 'page', body: { html: '<p>Body</p>' } }],
        }),
        ['parentPages', 0, 'basedOn'],
        'unknown parent page "missing"',
      ),
    ).toBe(true)
  })

  test('maps an unknown book parentRules parent to the document rule', () => {
    expect(
      hasIssue(issues(book({ parentRules: [{ parent: 'missing' }] })), ['parentRules', 0, 'parent'], 'unknown parent page "missing"'),
    ).toBe(true)
  })

  test('maps a body contents refusal to its document node', () => {
    expect(
      hasIssue(issues(book({ children: [{ type: 'contents', title: 'Contents' }] })), ['children', 0], 'contents belongs in frontMatter'),
    ).toBe(true)
  })

  test('maps a part-depth refusal to the nested document part', () => {
    const section = { type: 'section', children: [flow] }
    const nested = (name: string, children: unknown[]) => ({ type: 'part', name, children })
    const children = [
      nested('one', [nested('two', [nested('three', [nested('four', [nested('five', [nested('six', [nested('seven', [section])])])])])])]),
    ]
    expect(
      hasIssue(
        issues(book({ children })),
        ['children', 0, 'children', 0, 'children', 0, 'children', 0, 'children', 0, 'children', 0, 'children', 0],
        'exceeds the maximum part depth',
      ),
    ).toBe(true)
  })

  test('maps a paginated book without a page to the document page field', () => {
    expect(hasIssue(issues(book({ mode: 'paginated' })), ['page'], 'a paginated book needs page; set page or use continuous mode')).toBe(
      true,
    )
  })

  test('reports section numbering and opens policies once each', () => {
    const untitledFlow = { type: 'flow', html: '<p>Body</p>' }
    const numbering = issues(
      book({
        children: [{ type: 'section', title: 'Numbered', numbering: { restart: 2 }, children: [untitledFlow] }],
      }),
    ).filter((issue) => issue.message.includes('use the paginated layout'))
    expect(numbering).toHaveLength(1)

    const opens = issues(book({ children: [{ type: 'section', title: 'Opening', opens: 'continue', children: [untitledFlow] }] })).filter(
      (issue) => issue.message.includes('use another opens value to clear this refusal'),
    )
    expect(opens).toHaveLength(1)
  })

  test('reports an earlier variable refusal and a lowered book refusal once each', () => {
    const found = issues(
      book({
        parentRules: [{ parent: 'missing' }],
        variables: [{ type: 'variable', name: 'm', kind: 'meta', field: 'nope' }],
      }),
    )
    expect(found.filter((issue) => issue.message.includes('unknown metadata field "nope"'))).toHaveLength(1)
    expect(found.filter((issue) => issue.message.includes('unknown parent page "missing"'))).toHaveLength(1)
  })

  test('turns a printed page-body lowering error into a Zod issue', () => {
    const found = issues({
      type: 'document',
      kind: 'printed',
      print: { paper: 'a4' },
      parentPages: [{ type: 'parentPage', name: 'body' }],
      parentRules: [{ parent: 'body' }],
      children: [{ type: 'page' }],
    })
    expect(hasIssue(found, undefined, 'the document needs a page body')).toBe(true)
  })

  test('keeps valid book and printed documents parseable', () => {
    expect(Document.parse(book()).kind).toBe('book')
    expect(
      Document.parse({
        type: 'document',
        kind: 'printed',
        print: { paper: 'a4' },
        parentPages: [{ type: 'parentPage', name: 'body' }],
        parentRules: [{ parent: 'body' }],
        children: [{ type: 'page', body: { html: '<p>Body</p>' } }],
      }).kind,
    ).toBe('printed')
  })
})

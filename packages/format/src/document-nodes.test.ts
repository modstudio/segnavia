import { describe, expect, test } from 'bun:test'
import { z } from 'zod'
import { Document } from './document.ts'
import { DocumentNodeInput } from './document-node-input.ts'

function issues(result: ReturnType<typeof Document.safeParse>): z.core.$ZodIssue[] {
  expect(result.success).toBeFalse()
  if (result.success || !(result.error instanceof z.ZodError)) throw new Error('expected Document parsing to return a ZodError')
  return result.error.issues
}

function inputIssues(input: unknown): z.core.$ZodIssue[] {
  const result = DocumentNodeInput.safeParse(input)
  expect(result.success).toBeFalse()
  if (result.success) throw new Error('expected node input parsing to fail')
  return result.error.issues
}

function hasIssue(found: z.core.$ZodIssue[], path: PropertyKey[], message?: string): boolean {
  return found.some(
    (issue) => JSON.stringify(issue.path) === JSON.stringify(path) && (message === undefined || issue.message.includes(message)),
  )
}

function hasIssueStarting(found: z.core.$ZodIssue[], path: PropertyKey[], message: string): boolean {
  return found.some((issue) => JSON.stringify(issue.path) === JSON.stringify(path) && issue.message.startsWith(message))
}

const book = (children: unknown[]) => ({ type: 'document', kind: 'book', title: 'Book', mode: 'continuous', children })

describe('document node discrimination', () => {
  test('uses only the document-kind refusal for a part outside a book', () => {
    const found = issues(
      Document.safeParse({
        type: 'document',
        kind: 'printed',
        parentPages: [{ type: 'parentPage', name: 'body' }],
        parentRules: [{ parent: 'body' }],
        children: [{ type: 'part', name: 'one', title: 'One', children: [] }],
      }),
    )
    expect(hasIssue(found, ['children', 0, 'type'], 'printed document')).toBe(true)
    expect(found.map(({ message }) => message).join('\n')).not.toContain('part field')
  })

  test('reports a nested known node field at its full path', () => {
    const found = issues(
      Document.safeParse(
        book([
          {
            type: 'section',
            children: [
              { type: 'flow', html: '<p>One</p>' },
              { type: 'flow', html: '<p>Two</p>' },
              { type: 'division', name: 'middle', children: [] },
            ],
          },
        ]),
      ),
    )

    expect(hasIssue(found, ['children', 0, 'children', 2, 'name'])).toBe(true)
  })

  test('reports an unknown type and every known document node type in stable order', () => {
    const found = issues(Document.safeParse(book([{ type: 'mystery' }])))
    expect(
      hasIssue(
        found,
        ['children', 0, 'type'],
        'node type got "mystery"; use one of "division", "part", "section", "flow", "page", "slide", "placed", "contents", ' +
          '"record", "item", "label", "boardSection" to clear this refusal',
      ),
    ).toBe(true)
  })

  test('reports a missing type through the same refusal', () => {
    const found = issues(Document.safeParse(book([{}])))
    expect(
      hasIssue(
        found,
        ['children', 0, 'type'],
        'node type got absent; use one of "division", "part", "section", "flow", "page", "slide", "placed", "contents", ' +
          '"record", "item", "label", "boardSection" to clear this refusal',
      ),
    ).toBe(true)
  })

  test('names the value when a node is not an object', () => {
    const found = issues(Document.safeParse(book(['text'])))
    expect(hasIssueStarting(found, ['children', 0], 'node got "text";')).toBe(true)
  })

  test('lists every node type a command may carry, definitions included', () => {
    expect(
      hasIssue(
        inputIssues({ type: 'mystery' }),
        ['type'],
        'node type got "mystery"; use one of "division", "part", "section", "flow", "page", "slide", "placed", "contents", ' +
          '"record", "item", "label", "boardSection", "parentPage", "template", "noteSeries", "variable", "headTemplate", ' +
          '"condition", "edition" to clear this refusal',
      ),
    ).toBe(true)
  })

  test('reports a variable kind through its inner discriminator', () => {
    expect(hasIssue(inputIssues({ type: 'variable', name: 'running-head', kind: 'unknown' }), ['kind'])).toBe(true)
  })
})

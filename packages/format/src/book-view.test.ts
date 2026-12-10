import { describe, expect, test } from 'bun:test'
import { isRecord } from './closed-object.ts'
import { BookView, jsonSchemas } from './index.ts'

function bookViewSchema() {
  const schema = jsonSchemas()['bookView']
  if (!isRecord(schema)) throw new Error('the book view JSON Schema needs an object root')
  const properties = Object.entries(schema).find(([field]) => field === 'properties')?.[1]
  if (!isRecord(properties)) throw new Error('the book view JSON Schema needs properties')
  const required = Object.entries(schema).find(([field]) => field === 'required')?.[1]
  return { properties, required }
}

function bookViewError(input: unknown) {
  const result = BookView.safeParse(input)
  expect(result.success).toBe(false)
  if (result.success) throw new Error('expected the book view to be refused')
  return result.error
}

describe('book view', () => {
  test('parses a minimal view with scripts refused', () => {
    expect(BookView.parse({ html: '<main>Book</main>' })).toEqual({ html: '<main>Book</main>', scripts: 'refuse' })
    expect(BookView.parse({ html: '<main class="lead">Book</main>', style: { css: '.lead{color:purple}' } }).style?.css).toBe(
      '.lead{color:purple}',
    )
  })

  test('parses all book metadata', () => {
    expect(
      BookView.parse({ html: '<main>ספר</main>', flow: '<main>זרימה</main>', title: 'ספר', dir: 'rtl', lang: 'he', scripts: 'sandboxed' }),
    ).toEqual({
      html: '<main>ספר</main>',
      flow: '<main>זרימה</main>',
      title: 'ספר',
      dir: 'rtl',
      lang: 'he',
      scripts: 'sandboxed',
    })
  })

  test('refuses missing HTML and invalid metadata', () => {
    expect(BookView.safeParse({ title: 'Book' }).success).toBe(false)
    expect(BookView.safeParse({ html: 3 }).success).toBe(false)
    expect(BookView.safeParse({ html: '', dir: 'sideways' }).success).toBe(false)
    expect(BookView.safeParse({ html: '', scripts: 'allow' }).success).toBe(false)
    expect(bookViewError({ html: '', flow: 3 }).issues[0]?.path).toEqual(['flow'])
  })

  test('parses an optional pagination object', () => {
    const pagination = {
      paper: { width: 148, height: 210 },
      margin: { blockStart: 12, blockEnd: 12, inlineStart: 15, inlineEnd: 10 },
      columnGap: 4,
      geometries: [
        {
          paper: { width: 148, height: 210 },
          margin: { blockStart: 12, blockEnd: 12, inlineStart: 15, inlineEnd: 10 },
          columns: { count: 1, gap: 4 },
          parents: [{ name: 'segnavia:recto', margin: { blockStart: 12, blockEnd: 12, inlineStart: 15, inlineEnd: 10 } }],
        },
      ],
      direction: 'rtl' as const,
      numbering: { frontMatter: 'arabic' as const, body: 'hebrew' as const },
      rectoOpenings: true,
      orphans: 2,
      widows: 2,
      parents: [{ name: 'segnavia:recto', margin: { blockStart: 12, blockEnd: 12, inlineStart: 15, inlineEnd: 10 } }],
      endnotePlacement: 'book' as const,
      contents: { pageNumbers: true, depth: 2 },
      lineNoteSeries: [{ name: 'apparatus', system: 'arabic' as const }],
    }
    const parsed = BookView.parse({ html: '<main>ספר</main>', pagination })
    expect(parsed).toMatchObject({ html: '<main>ספר</main>', pagination })
    expect(parsed.pagination).not.toHaveProperty('fragmentation')
    expect(parsed.pagination?.variables).toEqual([])
    expect(parsed.pagination?.headTemplates).toEqual([])
  })

  test('exports its unresolved JSON Schema', () => {
    const { properties, required } = bookViewSchema()
    expect(required).toEqual(['html'])
    expect(properties).toHaveProperty('scripts')
    expect(properties).toHaveProperty('pagination')
    expect(properties).toHaveProperty('flow')
  })
})

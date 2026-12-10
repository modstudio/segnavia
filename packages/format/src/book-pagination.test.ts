import { describe, expect, test } from 'bun:test'
import { isDefinedBookContents, isDefinedDesignedSection, isDefinedTemplatedSection } from './book-section-test-helper.ts'
import { identifiedBookInput } from './book-test-helper.ts'
import { Book, isBookContents, jsonSchemas, noteMarkerIssues, resolveBookPagination } from './index.ts'

const chapter = { title: 'Chapter', html: '<p>Text</p>' }
const page = { paper: 'a5' as const, margin: { blockStart: 12, blockEnd: 12, inlineStart: 15, inlineEnd: 10 } }
const input = (overrides: Record<string, unknown> = {}) =>
  identifiedBookInput({ title: 'Book', mode: 'continuous', chapters: [chapter], ...overrides })


describe('book', () => {
  test('kind designed without pages is refused even when flowing fields are present', () => {
    const withHtml = Book.safeParse(
      identifiedBookInput({
        title: 'Book',
        mode: 'paginated',
        page,
        chapters: [{ kind: 'designed', title: 'Plate', html: '<p>Art</p>' }, chapter],
      }),
    )
    expect(JSON.stringify(withHtml.error?.issues)).toContain('a designed section needs at least one page')
    const titleOnly = Book.safeParse(
      identifiedBookInput({ title: 'Book', mode: 'paginated', page, chapters: [{ kind: 'designed', title: 'Plate' }, chapter] }),
    )
    expect(JSON.stringify(titleOnly.error?.issues)).toContain('a designed section needs at least one page')
  })

  test('an unknown section parent names the section and the name', () => {
    const result = Book.safeParse(
      input({
        mode: 'paginated',
        page,
        chapters: [{ title: 'Plate', kind: 'designed', parentRules: [{ parent: 'missing' }], pages: [{ html: '<p>Art</p>' }] }, chapter],
      }),
    )
    expect(result.error?.issues[0]?.message).toContain('section Plate')
    expect(result.error?.issues[0]?.message).toContain('"missing"')
    expect(result.error?.issues[0]?.message).toContain('add that parent page')
  })

  test('named parent pages join the four defaults in resolveBookPagination', () => {
    const pagination = resolveBookPagination(
      Book.parse(
        input({
          mode: 'paginated',
          page,
          parentPages: [{ name: 'ornament', basedOn: 'segnavia:blank', regions: { foot: { edge: 'blockEnd', html: '<div>❧</div>' } } }],
        }),
      ),
    )
    expect(pagination?.parents.map((parent) => parent.name)).toEqual([
      'segnavia:recto',
      'segnavia:verso',
      'segnavia:opener',
      'segnavia:blank',
      'ornament',
    ])
  })

  test('templated sections parse with a template, per-page override and slots', () => {
    const templated = {
      kind: 'templated' as const,
      title: 'Lessons',
      template: 'lesson',
      pages: [
        { regions: { heading: '<h1>One</h1>', 'reading-text': '<p>Read</p>' } },
        { template: 'lesson-alt', regions: { heading: '<h1>Two</h1>', 'reading-text': '<p>More</p>' } },
      ],
    }
    const book = Book.parse(
      input({
        mode: 'paginated',
        page,
        templates: [
          { name: 'lesson', html: '<div data-region="heading"></div><div data-region="reading-text"></div>' },
          { name: 'lesson-alt', html: '<div data-region="heading"></div>', parentRules: [{ parent: 'ornament' }] },
        ],
        parentPages: [{ name: 'ornament', basedOn: 'segnavia:blank' }],
        slots: [{ key: 'school', label: 'School', type: 'text', required: true }],
        chapters: [templated, chapter],
      }),
    )
    const first = book.body[0]
    expect(isDefinedTemplatedSection(first)).toBe(true)
    expect(first).toMatchObject({ kind: 'templated', title: 'Lessons', template: 'lesson', contents: true, pages: templated.pages })
    expect(book.slots).toEqual([{ key: 'school', label: 'School', type: 'text', required: true, overflow: 'wrap' }])
  })

  test('a continuous book refuses a templated section', () => {
    const result = Book.safeParse(
      input({
        templates: [{ name: 'lesson', html: '<div data-region="heading"></div>' }],
        chapters: [{ kind: 'templated', template: 'lesson', pages: [{ regions: { heading: '<h1>One</h1>' } }] }, chapter],
      }),
    )
    expect(result.error?.issues[0]).toMatchObject({
      path: ['mode'],
      message: "templated sections print in paginated mode; set mode: 'paginated' to clear this refusal",
    })
  })

  test('an unknown template names the section and the name', () => {
    const result = Book.safeParse(
      input({
        mode: 'paginated',
        page,
        chapters: [
          { kind: 'templated', title: 'Lessons', template: 'missing', pages: [{ regions: { heading: '<h1>One</h1>' } }] },
          chapter,
        ],
      }),
    )
    expect(result.error?.issues[0]?.message).toContain('section Lessons')
    expect(result.error?.issues[0]?.message).toContain('"missing"')
    expect(result.error?.issues[0]?.message).toContain('add that template')
  })

  test('a region key that is not an HTML name token names the section, page and key', () => {
    const result = Book.safeParse(
      input({
        mode: 'paginated',
        page,
        templates: [{ name: 'lesson', html: '<div data-region="heading"></div>' }],
        chapters: [
          { kind: 'templated', title: 'Lessons', template: 'lesson', pages: [{ regions: { 'reading text': '<p>Read</p>' } }] },
          chapter,
        ],
      }),
    )
    expect(result.error?.issues[0]?.path).toEqual(['chapters', 0, 'pages', 0, 'regions', 'reading text'])
    expect(result.error?.issues[0]?.message).toContain('section Lessons page 1 region "reading text"')
    expect(result.error?.issues[0]?.message).toContain('HTML name token')
  })

  test('a template name that is not an HTML name token is refused', () => {
    const result = Book.safeParse(
      input({
        mode: 'paginated',
        page,
        templates: [{ name: 'say "hi"', html: '<div data-region="heading"></div>' }],
        chapters: [chapter],
      }),
    )
    expect(result.error?.issues[0]?.path).toEqual(['templates', 0, 'name'])
    expect(result.error?.issues[0]?.message).toContain('template "say "hi""')
    expect(result.error?.issues[0]?.message).toContain('HTML name token')
  })

  test('body replaces legacy chapters and refuses a part without a section at its tree path', () => {
    const both = Book.safeParse(input({ body: [chapter], chapters: [{ title: 'Other', html: '<p>Other</p>' }] }))
    expect(both.error?.issues.map((issue) => issue.path)).toEqual([['body'], ['chapters']])
    expect(Book.safeParse(input({ body: [chapter], chapters: [chapter] })).success).toBe(false)

    const empty = Book.safeParse(input({ chapters: undefined, body: [{ name: 'part' }] }))
    expect(empty.error?.issues[0]?.path).toEqual(['body', 0])
    expect(empty.error?.issues[0]?.message).toBe('part body.0 has no section; add html or a section inside it to clear this refusal')
    expect(Book.safeParse(input({ chapters: undefined, body: [{ name: 'part', html: '<p>Opening</p>' }] })).success).toBe(true)
    expect(Book.safeParse(input({ chapters: undefined, body: [{ name: 'part', children: [chapter] }] })).success).toBe(true)
    expect(Book.safeParse(input({ chapters: undefined, body: [{ name: 'part', title: 'Only' }] })).success).toBe(false)
  })

  test('refuses part nesting beyond the named limit before recursive parsing', () => {
    const root: Record<string, unknown> = { name: 'part', html: '<p>Opening</p>', children: [] }
    let parent = root
    for (let index = 0; index < 9_999; index += 1) {
      const child: Record<string, unknown> = { name: 'part', html: '<p>Opening</p>', children: [] }
      parent['children'] = [child]
      parent = child
    }
    const result = Book.safeParse({ title: 'Book', mode: 'continuous', body: [root] })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.message).toContain('body.0.children.0.children.0')
    expect(result.error?.issues[0]?.message).toContain('maximum part depth of 6')
    expect(jsonSchemas()).not.toHaveProperty('book')
  })
})

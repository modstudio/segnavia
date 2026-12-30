import { expect, test } from 'bun:test'
import { bookFromDocument, Document } from '@segnavia/format'
import { bookDocument } from './book/book-document.ts'
import { parseDocument } from './document.ts'
import { documentOutlineSource } from './document-outline.ts'
import { resolveEdition } from './resolve-edition.ts'

const input = {
  type: 'document' as const,
  kind: 'book' as const,
  title: 'Worksheet',
  mode: 'continuous' as const,
  conditions: [
    { type: 'condition' as const, name: 'student' },
    { type: 'condition' as const, name: 'teacher' },
    { type: 'condition' as const, name: 'shared' },
  ],
  editions: [
    { type: 'edition' as const, name: 'student', conditions: ['student', 'shared'] },
    { type: 'edition' as const, name: 'teacher', conditions: ['teacher', 'shared'] },
  ],
  defaultEdition: 'student',
  children: [
    {
      type: 'section' as const,
      title: 'Questions',
      conditions: ['student', 'teacher'],
      children: [
        {
          type: 'flow' as const,
          html: '<h2>Visible heading</h2><p>Prompt <span data-segnavia-condition="student"> blank</span><span data-segnavia-condition="teacher"> answer</span><span data-note="footnote">visible note</span></p><div data-segnavia-condition="teacher">Key</div><p data-segnavia-condition="student teacher">Shared</p>',
        },
      ],
    },
    {
      type: 'section' as const,
      title: 'Placed answer',
      conditions: ['teacher'],
      children: [{ type: 'placed' as const, kind: 'page' as const, address: 'answer' }],
    },
    {
      type: 'section' as const,
      title: 'Teacher only',
      conditions: ['teacher'],
      children: [{ type: 'flow' as const, html: '<h2>Hidden heading</h2><p>Notes<span data-note="footnote">hidden note</span></p>' }],
    },
  ],
}

test('resolves the default edition with ANY matching and removes inline, block, node and section content', () => {
  const document = parseDocument(input, {
    newId: (() => {
      let id = 0
      return () => `id-${++id}`
    })(),
  })
  const resolved = resolveEdition(document)
  expect(resolved.children).toHaveLength(1)
  const section = resolved.children[0]
  expect(section).not.toHaveProperty('conditions')
  const children = section && 'children' in section ? section.children : []
  expect(children).toHaveLength(1)
  const flow = children?.[0]
  expect(flow?.type === 'flow' ? flow.html : '').toContain(' blank')
  expect(flow?.type === 'flow' ? flow.html : '').not.toContain(' answer')
  expect(flow?.type === 'flow' ? flow.html : '').toContain('Shared')
  expect(flow?.type === 'flow' ? flow.html : '').not.toContain('Key')
  expect(flow?.type === 'flow' ? flow.html : '').not.toContain('data-segnavia-condition')
})

test('selects a requested edition, strips markers, and refuses an unknown edition', () => {
  const document = parseDocument(input)
  const resolved = resolveEdition(document, 'teacher')
  expect(resolved.children).toHaveLength(3)
  const placed = resolved.children[1]
  expect(placed && 'children' in placed ? placed.children?.some((node) => node.type === 'placed') : false).toBeTrue()
  expect(JSON.stringify(resolved)).not.toContain('data-segnavia-condition')
  expect(JSON.stringify(resolved.children)).not.toContain('"conditions"')
  expect(() => resolveEdition(document, 'missing')).toThrow('requested edition "missing" is unknown')
})

test('returns the same document when no conditions are declared', () => {
  const document = parseDocument({ type: 'document', kind: 'page', children: [{ type: 'page', body: { html: '<p>Body</p>' } }] })
  expect(resolveEdition(document)).toBe(document)
  expect(() => resolveEdition(document, 'missing')).toThrow('requested edition "missing" is unknown')
})

function editionBody(document: Document, edition: string): string | undefined {
  const page = resolveEdition(document, edition).children[0]
  return page?.type === 'page' && page.body && 'html' in page.body ? page.body.html : undefined
}

test('marks active HTML names in declaration order and lets unmarked exceptions veto inclusion', () => {
  const html = [
    '<p data-segnavia-condition="shared teacher student" data-segnavia-label="fake">Both</p>',
    '<p data-segnavia-condition="teacher" data-segnavia-condition-except="shared student" data-segnavia-label-except="fake">Excluded</p>',
    '<p data-segnavia-condition-except="teacher">Kept</p>',
    '<p data-segnavia-condition="shared" data-segnavia-condition-except="student">' +
      '<span data-segnavia-condition="teacher">Nested</span></p>',
    '<p data-segnavia-condition="teacher"><span data-segnavia-condition="student">Inside</span></p>',
    '<p data-segnavia-marked="fake" data-segnavia-label="fake">Plain</p>',
  ].join('')
  const document = Document.parse({
    type: 'document',
    kind: 'page',
    conditions: [
      { type: 'condition', name: 'student', label: 'Student', exceptLabel: 'Staff' },
      { type: 'condition', name: 'teacher' },
      { type: 'condition', name: 'shared', label: 'Shared', exceptLabel: 'Private' },
    ],
    editions: [
      { type: 'edition', name: 'marked', conditions: ['student'], marked: ['teacher', 'student'] },
      { type: 'edition', name: 'off', conditions: ['student'] },
      { type: 'edition', name: 'mixed', conditions: ['teacher', 'student'], marked: ['shared', 'student'] },
    ],
    defaultEdition: 'marked',
    children: [{ type: 'page', conditions: ['student'], body: { html } }],
  })
  expect(editionBody(document, 'off')).toBe('<p>Both</p><p>Kept</p><p>Plain</p>')
  expect(editionBody(document, 'marked')).toBe(
    '<p data-segnavia-marked="student teacher" data-segnavia-label="Student">Both</p>' +
      '<p data-segnavia-marked="teacher" data-segnavia-marked-except="student" data-segnavia-label-except="Staff">Excluded</p>' +
      '<p data-segnavia-marked-except="teacher">Kept</p>' +
      '<p data-segnavia-marked="teacher"><span data-segnavia-marked="student" data-segnavia-label="Student">Inside</span></p>' +
      '<p>Plain</p>',
  )
  expect(editionBody(document, 'mixed')).toBe(
    '<p data-segnavia-marked="student shared" data-segnavia-label="Student, Shared">Both</p>' +
      '<p data-segnavia-marked-except="student shared" data-segnavia-label-except="Staff, Private">Excluded</p>' +
      '<p data-segnavia-marked="shared" data-segnavia-label="Shared" ' +
      'data-segnavia-marked-except="student" data-segnavia-label-except="Staff"><span>Nested</span></p>' +
      '<p><span data-segnavia-marked="student" data-segnavia-label="Student">Inside</span></p><p>Plain</p>',
  )
  expect(document.children[0]).toMatchObject({ body: { html } })
})

test('strips authored marks even without conditions', () => {
  const html =
    '<p data-segnavia-marked="fake" data-segnavia-label="fake" ' +
    'data-segnavia-marked-except="fake" data-segnavia-label-except="fake">Body</p>'
  const document = Document.parse({
    type: 'document',
    kind: 'page',
    children: [{ type: 'page', body: { html } }],
  })
  expect(resolveEdition(document).children[0]).toMatchObject({ body: { html: '<p>Body</p>' } })
})

test('removes an edition-emptied container and refuses an edition-empty document', () => {
  const conditions = [{ type: 'condition' as const, name: 'teacher' }]
  const editions = [
    { type: 'edition' as const, name: 'student', conditions: [] },
    { type: 'edition' as const, name: 'teacher', conditions: ['teacher'] },
  ]
  const document = parseDocument({
    type: 'document',
    kind: 'book',
    title: 'Worksheet',
    mode: 'continuous',
    conditions,
    editions,
    defaultEdition: 'student',
    children: [
      { type: 'section', title: 'Visible', children: [{ type: 'flow', html: '<p>Question</p>' }] },
      {
        type: 'section',
        title: 'Teacher placement',
        children: [{ type: 'placed', kind: 'page', address: 'answer', conditions: ['teacher'] }],
      },
    ],
  })
  const resolved = resolveEdition(document, 'student')
  expect(resolved.children.map((node) => ('title' in node ? node.title : undefined))).toEqual(['Visible'])
  expect(() => bookFromDocument(resolved)).not.toThrow()

  const onlyHidden = Document.parse({
    type: 'document',
    kind: 'book',
    title: 'Worksheet',
    mode: 'continuous',
    conditions,
    editions,
    defaultEdition: 'student',
    children: [
      {
        type: 'section',
        title: 'Teacher placement',
        children: [{ type: 'placed', kind: 'page', address: 'answer', conditions: ['teacher'] }],
      },
    ],
  })
  expect(() => resolveEdition(onlyHidden, 'student')).toThrow(
    'edition "student" leaves the document with no content; mark at least one child for it to clear this refusal',
  )
})

test('resolves exact HTML in every book carrier', () => {
  const marked = '<span dir="rtl" lang="he" data-field="answer" data-segnavia-condition="teacher">Answer</span>'
  const document = parseDocument({
    type: 'document',
    kind: 'book',
    title: 'Carriers',
    mode: 'paginated',
    page: { paper: 'letter', margin: { blockStart: 15, blockEnd: 15, inlineStart: 15, inlineEnd: 15 } },
    conditions: [{ type: 'condition', name: 'teacher' }],
    editions: [
      { type: 'edition', name: 'student', conditions: [] },
      { type: 'edition', name: 'teacher', conditions: ['teacher'] },
    ],
    defaultEdition: 'student',
    parentPages: [{ type: 'parentPage', name: 'parent', regions: { head: { edge: 'blockStart', html: marked } } }],
    templates: [{ type: 'template', name: 'template', html: marked }],
    children: [
      { type: 'part', name: 'part', html: marked, children: [{ type: 'flow', title: 'Visible', html: '<p>Visible</p>' }] },
      { type: 'section', title: 'Page', template: 'template', children: [{ type: 'page', regions: { head: marked } }] },
    ],
  })
  const expected = '<span dir="rtl" lang="he" data-field="answer">Answer</span>'
  for (const [edition, html] of [
    ['student', ''],
    ['teacher', expected],
  ] as const) {
    const resolved = resolveEdition(document, edition)
    const part = resolved.children[0]
    const section = resolved.children[1]
    const page = section && 'children' in section ? section.children?.[0] : undefined
    expect(part?.type === 'part' ? part.html : undefined).toBe(html)
    expect(page?.type === 'page' ? page.regions?.head : undefined).toBe(html)
    expect(resolved.templates[0]?.html).toBe(html)
    expect(resolved.parentPages[0]?.regions.head?.html).toBe(html)
  }

  const pageDocument = parseDocument({
    type: 'document',
    kind: 'page',
    conditions: [{ type: 'condition', name: 'teacher' }],
    editions: [
      { type: 'edition', name: 'student', conditions: [] },
      { type: 'edition', name: 'teacher', conditions: ['teacher'] },
    ],
    defaultEdition: 'student',
    children: [{ type: 'page', body: { html: marked } }],
  })
  const bodyHtml = (edition: string) => {
    const page = resolveEdition(pageDocument, edition).children[0]
    return page?.type === 'page' && page.body && 'html' in page.body ? page.body.html : undefined
  }
  expect(bodyHtml('student')).toBe('')
  expect(bodyHtml('teacher')).toBe(expected)
})

test('resolves exact HTML in slide content', () => {
  const marked = '<span dir="rtl" lang="he" data-field="answer" data-segnavia-condition="teacher">Answer</span>'
  const document = parseDocument({
    type: 'document',
    kind: 'deck',
    title: 'Slides',
    conditions: [{ type: 'condition', name: 'teacher' }],
    editions: [
      { type: 'edition', name: 'student', conditions: [] },
      { type: 'edition', name: 'teacher', conditions: ['teacher'] },
    ],
    defaultEdition: 'student',
    children: [{ type: 'slide', id: 'slide', content: { kind: 'html', html: marked } }],
  })
  const slideHtml = (edition: string) => {
    const slide = resolveEdition(document, edition).children[0]
    return slide?.type === 'slide' && 'kind' in slide.content && slide.content.kind === 'html' ? slide.content.html : undefined
  }
  expect(slideHtml('student')).toBe('')
  expect(slideHtml('teacher')).toBe('<span dir="rtl" lang="he" data-field="answer">Answer</span>')
})

test('removes hidden headings from outlines and contents and hidden notes from numbering', () => {
  const resolved = resolveEdition(parseDocument(input))
  expect(documentOutlineSource(resolved).headings.map((heading) => heading.title)).not.toContain('Hidden heading')
  const built = bookDocument(bookFromDocument(resolved)).html
  expect(built).toContain('Visible heading')
  expect(built).toContain('visible note')
  expect(built).not.toContain('Hidden heading')
  expect(built).not.toContain('hidden note')
  expect(built).toContain('id="segnavia-fn-1-1"')
  expect(built).not.toContain('segnavia-fn-1-2')
})

test('keeps the kavana declaration when an edition omits its only value', () => {
  const document = Document.parse({
    ...input,
    headTemplates: [{ type: 'headTemplate', name: 'head', parts: [{ variable: 'kavana' }] }],
    children: [input.children[0], { ...input.children[2], opener: { kavana: 'Intention' } }],
  })
  const book = bookFromDocument(resolveEdition(document, 'student'))
  expect(book.body).toHaveLength(1)
  expect(book.variables).toContainEqual({ name: 'kavana', kind: 'text', from: 'kavana', pick: 'first' })
})

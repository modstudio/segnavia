import { expect, test } from 'bun:test'
import { Book } from './book.ts'
import { Document } from './document.ts'
import { bookFromDocument } from './document-lowering.ts'
import { contentVariablePartSchema, refusalIssues } from './document-variables-test-helper.ts'
import { expectDefined } from './expect-defined.test-helper.ts'

test('parses typed variables and refuses invalid names and references with remedies', () => {
  const base = {
    type: 'document' as const,
    kind: 'book' as const,
    title: 'Book',
    mode: 'continuous' as const,
    children: [{ type: 'flow' as const, title: 'Section', html: '<p data-variable="topic">Body</p>' }],
  }
  expect(
    Document.parse({
      ...base,
      variables: [
        { type: 'variable', name: 'topic', kind: 'text', from: 'content' },
        { type: 'variable', name: 'folio', kind: 'folio' },
        { type: 'variable', name: 'pages', kind: 'pages', of: 'document' },
      ],
    }).variables,
  ).toMatchObject([
    { name: 'topic', kind: 'text', from: 'content', pick: 'first' },
    { name: 'folio', kind: 'folio', of: 'numbering' },
    { name: 'pages', kind: 'pages', of: 'document' },
  ])
  expect(() => Document.parse(base)).toThrow(
    /data-variable names undeclared variable.*topic.*declare that variable or remove data-variable to clear this refusal/,
  )
  expect(() =>
    Document.parse({
      ...base,
      variables: [
        { type: 'variable', name: 'topic', kind: 'text', from: 'content' },
        { type: 'variable', name: 'topic', kind: 'text', from: 'content' },
      ],
    }),
  ).toThrow(/variable name.*topic.*is declared more than once; keep one declaration or rename one to clear this refusal/)
  expect(() =>
    Document.parse({ ...base, variables: [{ type: 'variable', name: 'segnavia:topic', kind: 'text', from: 'content' }] }),
  ).toThrow(/variable name.*segnavia:topic.*is reserved for the library; rename it without the segnavia: prefix to clear this refusal/)
})

test('names the document node holding an undeclared data-variable', () => {
  const result = Document.safeParse({
    type: 'document',
    kind: 'book',
    title: 'Book',
    mode: 'paginated',
    page: { paper: 'a5', margin: { blockStart: 12, blockEnd: 12, inlineStart: 12, inlineEnd: 12 } },
    templates: [{ type: 'template', name: 'layout', html: '<main data-region="body"></main>' }],
    children: [
      {
        type: 'section',
        title: 'Section',
        template: 'layout',
        children: [{ type: 'page', regions: { body: '<p data-variable="missing">Body</p>' } }],
      },
    ],
  })
  expect(result.success).toBe(false)
  const issue = refusalIssues(result).find(({ path }) => path.join('.') === 'children.0.children.0')
  expectDefined(issue)
  expect(issue.message).toContain('children[0].children[0]: data-variable names undeclared variable "missing"')
})

test('refuses a data-motif field on an element without data-motif', () => {
  expect(() =>
    Document.parse({
      type: 'document',
      kind: 'page',
      children: [{ type: 'page', body: { html: '<h1 data-motif-title="Held">Title</h1>' } }],
    }),
  ).toThrow(
    new RegExp(
      'children\\[0\\]: <h1> \\\\"data-motif-title\\\\" needs data-motif on the same element; add data-motif or remove ' +
        '\\\\"data-motif-title\\\\" to clear this refusal',
    ),
  )
})

test('refuses retired slot paths while leaving host-declared paths for the merged slot check', () => {
  const base = {
    type: 'document' as const,
    kind: 'book' as const,
    title: 'Book',
    mode: 'continuous' as const,
    children: [{ type: 'flow' as const, title: 'Section', html: '<p>Body</p>' }],
  }
  expect(() =>
    Document.parse({ ...base, children: [{ type: 'flow', title: 'Section', html: '<p data-slot-value="host.path">Body</p>' }] }),
  ).not.toThrow()
  expect(() =>
    Document.parse({ ...base, children: [{ type: 'flow', title: 'Section', html: '<p data-slot-value="printedPage.number">Body</p>' }] }),
  ).toThrow(
    new RegExp(
      'retired slot path.*printedPage\\.number.*printed-page paths were replaced by folio and pages variables placed through ' +
        'head templates; declare a variable and place it to clear this refusal',
    ),
  )
  expect(() =>
    Document.parse({
      ...base,
      children: [{ type: 'flow', title: 'Section', html: '<!-- data-slot-value="printedPage.number" --><p>Body</p>' }],
    }),
  ).not.toThrow()
  expect(() =>
    Document.parse({ ...base, children: [{ type: 'flow', title: 'Section', html: '<p data-slot-value="record.typo">Body</p>' }] }),
  ).toThrow(/data-slot-value names undefined slot path.*record\.typo.*declare that slot or remove data-slot-value to clear this refusal/)
  expect(() =>
    Document.parse({
      ...base,
      data: { slots: [{ key: 'person.name', label: 'Name', type: 'text' }] },
      templates: [
        {
          type: 'template',
          name: 'record',
          html: '<p data-slot-value="record.title"></p>',
          slots: [{ key: 'title', label: 'Title', type: 'text' }],
        },
      ],
      children: [
        {
          type: 'flow',
          title: 'Section',
          html: '<p data-slot-value="person.name"></p><time data-slot-value="asOf.date"></time>',
        },
      ],
    }),
  ).not.toThrow()
})

test('checks variables and exact motif forms in parent-page regions', () => {
  const base = {
    type: 'document' as const,
    kind: 'printed' as const,
    parentRules: [{ parent: 'body' }],
    print: { paper: 'a4' as const },
    children: [{ type: 'page' as const, body: { html: '<p>Body</p>' } }],
  }
  const region = (html: string) => [{ type: 'parentPage' as const, name: 'body', regions: { head: { edge: 'blockStart' as const, html } } }]
  expect(() => Document.parse({ ...base, parentPages: region('<span data-variable="missing"></span>') })).toThrow(
    /parentPages\[0\]\.regions\.head: data-variable names undeclared variable .*missing/,
  )
  expect(() => Document.parse({ ...base, parentPages: region('<span data-motif-name="missing"></span>') })).toThrow(
    /parentPages\[0\]\.regions\.head: <span> \\"data-motif-name\\" needs data-motif on the same element/,
  )
  expect(() => Document.parse({ ...base, parentPages: region('<span data-motifs-name="missing"></span>') })).toThrow(
    /parentPages\[0\]\.regions\.head: <span> has malformed motif attribute \\"data-motifs-name\\"/,
  )
  expect(() => Document.parse({ ...base, parentPages: region('<segnavia-motif data-motif-name="x"></segnavia-motif>') })).toThrow(
    /parentPages\[0\]\.regions\.head: <segnavia-motif> is not a document HTML element; place a motif with data-motif/,
  )
  expect(() => Document.parse({ ...base, parentPages: region('<span data-slot-value="host.only"></span>') })).toThrow(
    /parentPages\[0\]\.regions\.head: data-slot-value names undefined slot path \\"host\.only\\"/,
  )
})

test('ignores data-motif field text in comments and attribute values', () => {
  expect(() =>
    Document.parse({
      type: 'document',
      kind: 'page',
      children: [
        {
          type: 'page',
          body: { html: '<!-- data-motif-comment --><a href="/x?data-motif-link=1" title="data-motif-title=x">Link</a>' },
        },
      ],
    }),
  ).not.toThrow()
})

test('names template html holding an undeclared data-variable', () => {
  const result = Document.safeParse({
    type: 'document',
    kind: 'book',
    title: 'Book',
    mode: 'continuous',
    templates: [{ type: 'template', name: 'layout', html: '<main data-variable="missing"></main>' }],
    children: [{ type: 'flow', title: 'Body', html: '<p>Body</p>' }],
  })
  expect(result.success).toBe(false)
  const issue = refusalIssues(result).find(({ path }) => path.join('.') === 'templates.0')
  expectDefined(issue)
  expect(issue.message).toContain('templates[0]: data-variable names undeclared variable "missing"')
})

test('validates head template placements and parts at parse', () => {
  const base = {
    type: 'document' as const,
    kind: 'printed' as const,
    parentRules: [{ parent: 'body' }],
    print: { paper: 'a4' },
    children: [{ type: 'page' as const, body: { html: '<p>Body</p>' } }],
  }
  expect(() =>
    Document.parse({
      ...base,
      parentPages: [
        {
          type: 'parentPage',
          name: 'body',
          regions: { head: { edge: 'blockStart', html: '<span data-motif="segnavia:head-template" data-motif-name="missing"></span>' } },
        },
      ],
    }),
  ).toThrow(/placement names undeclared template.*missing/)
  expect(() =>
    Document.parse({
      ...base,
      parentPages: [
        {
          type: 'parentPage',
          name: 'body',
          regions: {
            head: {
              edge: 'blockStart',
              html: '<span data-motif="ornament" data-motif-name="host"></span><span data-motif="segnavia:head-template"></span>',
            },
          },
        },
      ],
    }),
  ).toThrow(/head-template placement has no data-motif-name; add data-motif-name or remove the placement to clear this refusal/)
  expect(() =>
    Document.parse({
      ...base,
      parentPages: [
        {
          type: 'parentPage',
          name: 'body',
          regions: { head: { edge: 'blockStart', html: '<span data-motif="segnavia:head-template"></span>' } },
        },
      ],
    }),
  ).toThrow(/head-template placement has no data-motif-name; add data-motif-name or remove the placement to clear this refusal/)
  expect(() =>
    Document.parse({
      ...base,
      parentPages: [{ type: 'parentPage', name: 'body' }],
      headTemplates: [{ type: 'headTemplate', name: 'head', parts: [{ variable: 'missing' }] }],
    }),
  ).toThrow(/undeclared variable.*missing/)
  expect(() =>
    Document.parse({
      ...base,
      parentPages: [{ type: 'parentPage', name: 'body' }],
      headTemplates: [{ type: 'headTemplate', name: 'head', parts: [{ record: 'missing' }] }],
    }),
  ).toThrow(/undeclared record slot.*missing/)
  expect(() =>
    Document.parse({
      ...base,
      parentPages: [{ type: 'parentPage', name: 'body' }],
      variables: [{ type: 'variable', name: 'record-index', kind: 'record', value: 'position' }],
    }),
  ).toThrow(/index|count/)
})


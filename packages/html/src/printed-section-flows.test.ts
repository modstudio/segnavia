import { expect, test } from 'bun:test'
import { Page } from '@segnavia/format'
import { resolvePrintedPageHtml } from './markdown.ts'
import { printedSectionFlows } from './printed-section-flows.ts'

test('binds record values and marks the printed flow', () => {
  const html = printedSectionFlows(
    [
      {
        id: 'row-1',
        html: '<p data-slot-value="name"></p>',
        values: { name: 'Ada' },
        recordTemplate: { name: 'row', slots: [{ key: 'name' }] },
        record: { index: 1, count: 3 },
      },
    ],
    [{ parent: 'body' }],
  )
  expect(html).toContain('<p dir="auto">Ada</p>')
  expect(html).not.toContain('data-slot-value')
  expect(html).toContain('data-record-index="1"')
  expect(html).toContain('data-record-count="3"')
})

test('writes a printed section parentRules override on its flow', () => {
  const rules = [{ parent: 'cover' }]
  const html = printedSectionFlows([{ id: 'cover', html: '<h1>Cover</h1>', parentRules: rules }], [{ parent: 'body' }])
  expect(html).toContain('data-segnavia-parent-rules="[{&quot;parent&quot;:&quot;cover&quot;}]"')
})

const destinationFacts = (html: string) => ({
  targetBlocks: html.match(/class="segnavia-targets"/g)?.length ?? 0,
  headingIds: [...html.matchAll(/<h[1-6][^>]*id="([^"]+)"/g)].map((match) => match[1]),
  hrefs: [...html.matchAll(/<a href="#([^"]+)" tabindex="-1">/g)].map((match) => match[1]),
})

test('a printed section collects its heading destinations outside the flow', () => {
  const destinations: string[] = []
  const html = printedSectionFlows(
    [{ id: 'section', html: '<h1 data-segnavia-id="title">Title</h1><h2 data-segnavia-id="detail">Detail</h2>' }],
    [{ parent: 'body' }],
    destinations,
  )
  expect(destinationFacts(html)).toEqual({ targetBlocks: 0, headingIds: ['title', 'detail'], hrefs: [] })
  expect(destinations).toEqual(['title', 'detail'])
})

test('a printed record collects prefixed heading destinations outside the flow', () => {
  const destinations: string[] = []
  const html = printedSectionFlows(
    [
      {
        id: 'row-1',
        html: '<h1 data-segnavia-id="name" data-slot-value="name"></h1>',
        values: { name: 'Ada' },
        recordTemplate: { name: 'row', slots: [{ key: 'name' }] },
        record: { index: 1, count: 1 },
      },
    ],
    [{ parent: 'body' }],
    destinations,
  )
  expect(destinationFacts(html)).toEqual({ targetBlocks: 0, headingIds: ['row-1-name'], hrefs: [] })
  expect(destinations).toEqual(['row-1-name'])
})

test('an implicit printed section collects its heading destination outside the flow', () => {
  const page = Page.parse({
    html: '<h1 id="heading" data-segnavia-id="heading">Heading</h1>',
    print: { paper: 'letter' },
    printedPages: { parents: [{ name: 'body' }], parentRules: [{ parent: 'body' }] },
  })
  const resolved = resolvePrintedPageHtml(page)
  const destinations: string[] = []
  const html = printedSectionFlows(resolved.printedPages.sections, resolved.printedPages.parentRules, destinations)
  expect(destinationFacts(html)).toEqual({ targetBlocks: 0, headingIds: ['heading'], hrefs: [] })
  expect(destinations).toEqual(['heading'])
})

import { expect, test } from 'bun:test'
import { Page } from '@segnavia/format'
import { resolvePrintedPageHtml } from '@segnavia/html'
import { printedPageValueDocument } from './printed-page-document.ts'

const page = Page.parse({
  html: '<p>Body</p>',
  print: { paper: 'a4' },
  printedPages: {
    parents: [{ name: 'body', margin: { blockStart: 20, blockEnd: 20, inlineStart: 20, inlineEnd: 20 } }],
    parentRules: [{ parent: 'body' }],
  },
})

test('places implicit heading destinations before and outside the measured galleys', () => {
  const headed = Page.parse({ ...page, body: { html: '<h1 data-segnavia-id="heading">Heading</h1>' } })
  const html = printedPageValueDocument(resolvePrintedPageHtml(headed), { nonce: 'held' })

  expect(html).toContain(
    '<div class="segnavia-targets" aria-hidden="true"><a href="#heading" tabindex="-1">\u200b</a></div><div data-segnavia-galleys><div data-segnavia-flow="printed-page"',
  )
  expect(html.match(/class="segnavia-targets"/g)).toHaveLength(1)
  expect(html.match(/<h1[^>]*id="heading"/g)).toHaveLength(1)
})

test('places all section heading destinations together outside the measured galleys', () => {
  const sectioned = Page.parse({
    ...page,
    body: undefined,
    printedPages: {
      ...page.printedPages,
      sections: [
        { id: 'one', html: '<h1 data-segnavia-id="first">First</h1>' },
        {
          id: 'row-1',
          html: '<h2 data-segnavia-id="name" data-slot-value="name"></h2>',
          values: { name: 'Ada' },
          recordTemplate: { name: 'row', slots: [{ key: 'name' }] },
          record: { index: 1, count: 1 },
        },
      ],
    },
  })
  const html = printedPageValueDocument(resolvePrintedPageHtml(sectioned), { nonce: 'held' })
  const targets = html.indexOf('class="segnavia-targets"')
  const galleys = html.indexOf('data-segnavia-galleys')
  const firstFlow = html.indexOf('data-segnavia-flow', galleys)

  expect(targets).toBeGreaterThan(-1)
  expect(targets).toBeLessThan(galleys)
  expect(galleys).toBeLessThan(firstFlow)
  expect(html).toContain('<a href="#first" tabindex="-1">\u200b</a><a href="#row-1-name" tabindex="-1">\u200b</a>')
  expect(html.slice(galleys, html.indexOf('<script nonce="held">', galleys))).not.toContain('class="segnavia-targets"')
})

test('places a designed-page heading destination outside the measured galleys', () => {
  const designed = Page.parse({
    ...page,
    body: undefined,
    printedPages: {
      ...page.printedPages,
      sections: [{ id: 'designed', pages: [{ html: '<h1 data-segnavia-id="art">Art</h1>' }] }],
    },
  })
  const html = printedPageValueDocument(resolvePrintedPageHtml(designed), { nonce: 'held' })
  const galleys = html.indexOf('data-segnavia-galleys')

  expect(html).toContain('<a href="#art" tabindex="-1">\u200b</a>')
  expect(html.indexOf('href="#art"')).toBeLessThan(galleys)
  expect(html.slice(galleys, html.indexOf('<script nonce="held">', galleys))).not.toContain('class="segnavia-targets"')
})

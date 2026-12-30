import { expect, test } from 'bun:test'
import { Document } from '@segnavia/format'
import { resolveEdition } from './resolve-edition.ts'

function editionBody(document: Document): string | undefined {
  const page = resolveEdition(document).children[0]
  return page?.type === 'page' && page.body && 'html' in page.body ? page.body.html : undefined
}

test('adds condition styles in declaration order across both kinds of mark', () => {
  const document = Document.parse({
    type: 'document',
    kind: 'page',
    conditions: [
      { type: 'condition', name: 'first', style: 'shade' },
      { type: 'condition', name: 'second', style: 'edge' },
    ],
    editions: [{ type: 'edition', name: 'marked', conditions: [], marked: ['second', 'first'] }],
    defaultEdition: 'marked',
    children: [
      {
        type: 'page',
        body: {
          html:
            '<span class="original" data-segnavia-condition="second" data-segnavia-condition-except="first">Text</span>' +
            '<p data-segnavia-condition-except="second">Other</p>',
        },
      },
    ],
  })
  const html = editionBody(document)
  expect(html).toContain('class="original segnavia-style-shade segnavia-style-edge"')
  expect(html).toContain('data-segnavia-marked="second"')
  expect(html).toContain('data-segnavia-marked-except="first"')
  expect(html).toContain('data-segnavia-marked-except="second" class="segnavia-style-edge"')
})

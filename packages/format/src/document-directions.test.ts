import { expect, test } from 'bun:test'
import { Document } from './document.ts'
import { pageFromDocument } from './document-lowering.ts'

test('direction rule colors resolve against both sheets when lowering a document', () => {
  const document = Document.parse({
    type: 'document',
    kind: 'page',
    brand: 'house',
    style: { tokens: { colors: { ink: '#123456' } } },
    directionLayout: {
      ruleAbove: { color: { token: 'nope' }, width: { value: 3, unit: 'pt' } },
      ruleBelow: { color: { token: 'ink' }, width: { value: 3, unit: 'pt' } },
    },
    children: [{ type: 'page', body: { html: '<p>Body</p>' } }],
  })
  expect(() => pageFromDocument(document, {})).toThrow(
    'directionLayout.ruleAbove.color.token could not be resolved: "nope" is unknown in tokens.colors; ' +
      'add tokens.colors.nope or use a literal value to clear this refusal',
  )
  expect(pageFromDocument(document, { tokens: { colors: { nope: '#cc0000' } } }).brandName).toBe('house')
})

test('refuses a negative direction rule size', () => {
  const rule = (width: number, offset: number) => ({
    type: 'document',
    kind: 'page',
    directionLayout: { ruleAbove: { color: '#000', width: { value: width, unit: 'pt' }, offset: { value: offset, unit: 'pt' } } },
    children: [{ type: 'page', body: { html: '<p>Body</p>' } }],
  })
  expect(Document.safeParse(rule(1, 0)).success).toBe(true)
  expect(Document.safeParse(rule(-1, 0)).success).toBe(false)
  expect(Document.safeParse(rule(1, -1)).success).toBe(false)
})

test('refuses a picture marker height of zero or less', () => {
  const marked = (value: number) => ({
    type: 'document',
    kind: 'page',
    directionTypes: [{ name: 'one', marker: { src: 'data:image/png;base64,AA==', alt: 'mark', height: { value, unit: 'pt' } } }],
    children: [{ type: 'page', body: { html: '<p>Body</p>' } }],
  })
  expect(Document.safeParse(marked(8)).success).toBe(true)
  expect(Document.safeParse(marked(0)).success).toBe(false)
  expect(Document.safeParse(marked(-1)).success).toBe(false)
})

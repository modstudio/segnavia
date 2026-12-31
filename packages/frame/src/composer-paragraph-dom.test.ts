import { expect, test } from 'bun:test'
import {
  COMPOSITION_CONTINUATION_ATTRIBUTE,
  COMPOSITION_IDENTITY_ATTRIBUTE,
  lineFragment,
  markCompositionContinuations,
  paragraphLineNodes,
} from './composer-paragraph-dom.ts'

function fixture() {
  const output: string[] = []
  const doc = {
    createDocumentFragment: () => ({ append: (child: unknown) => output.push(String(child)), querySelectorAll: () => [] }),
    createTextNode: (data: string) => ({ nodeType: 3, data, toString: () => data }),
    createRange: () => ({ setStart: () => undefined, setEnd: () => undefined, cloneContents: () => '<em>ב</em>ג' }),
    createElement: (tag: string) => ({
      nodeType: 1,
      style: { cssText: '' },
      setAttribute: () => undefined,
      append: () => undefined,
      querySelectorAll: () => [],
      cloneNode: () => ({
        child: '',
        appendChild(child: unknown) {
          this.child = String(child)
        },
        toString() {
          return `<${tag}>${this.child}</${tag.split(' ')[0] ?? ''}>`
        },
      }),
      dir: '',
    }),
  } as unknown as Document
  return { doc, output }
}

test('builds line nodes without writing the source paragraph', () => {
  let replaced = false
  const { doc } = fixture()
  const paragraph = doc.createElement('p')
  paragraph.replaceChildren = () => {
    replaced = true
  }
  const text = doc.createTextNode('one')
  Object.defineProperty(text, 'parentElement', { value: paragraph })
  const output = paragraphLineNodes(
    paragraph,
    [{ kind: 'text', text: 'one', width: 3, node: text, start: 0, end: 3 }],
    [{ start: 0, end: 1, wordSpacing: 0, ratio: 0, hyphen: false, forced: false }],
    doc,
    'ltr',
    { identity: 'data-identity', continuation: 'data-continuation', variableValue: 'data-variable-value' },
    doc.createRange(),
  )
  expect(replaced).toBe(false)
  expect(output).toHaveLength(1)
  expect(output[0]?.style.cssText).toContain('text-align:start')
})

test('retains nested inline ancestors for a text slice and a range inside the same span', () => {
  const { doc, output } = fixture()
  const paragraph = doc.createElement('p')
  const span = doc.createElement('span lang="he"')
  const emphasis = doc.createElement('em')
  const text = doc.createTextNode('אב')
  const other = doc.createTextNode('ג')
  Object.defineProperty(span, 'parentElement', { value: paragraph })
  Object.defineProperty(emphasis, 'parentElement', { value: span })
  Object.defineProperty(text, 'parentElement', { value: emphasis })
  Object.defineProperty(other, 'parentElement', { value: span })
  const range = doc.createRange()
  Object.defineProperty(range, 'commonAncestorContainer', { value: span })
  const tokens = [
    { kind: 'text', text: 'א', width: 1, node: text, start: 0, end: 1 },
    { kind: 'text', text: 'ב', width: 1, node: text, start: 1, end: 2 },
    { kind: 'text', text: 'ג', width: 1, node: other, start: 0, end: 1 },
  ] as const
  const line = { wordSpacing: 0, ratio: 0, hyphen: false, forced: false }
  lineFragment(tokens, { ...line, start: 0, end: 1 }, { doc, range, paragraph })
  lineFragment(tokens, { ...line, start: 1, end: 3 }, { doc, range, paragraph })
  expect(output).toEqual(['<span lang="he"><em>א</em></span>', '<span lang="he"><em>ב</em>ג</span>'])
})

function identityFragment(doc: Document, held: Map<string, string>): ParentNode {
  return Object.assign(doc.createDocumentFragment(), {
    querySelectorAll: () => [
      {
        getAttribute: (name: string) => held.get(name) ?? null,
        removeAttribute: (name: string) => held.delete(name),
        setAttribute: (name: string, value: string) => held.set(name, value),
      },
    ],
  })
}

test('marks continuation identities while keeping the first clone authoritative', () => {
  const attributes = [
    new Map([
      ['data-segnavia-composition-identity', '4'],
      ['data-segnavia-composition-variable-value', 'whole value'],
    ]),
    new Map([['data-segnavia-composition-identity', '4']]),
  ]
  const { doc } = fixture()
  const fragments = attributes.map((held) => identityFragment(doc, held))
  markCompositionContinuations(fragments, COMPOSITION_IDENTITY_ATTRIBUTE, COMPOSITION_CONTINUATION_ATTRIBUTE)
  expect(attributes[0]?.get('data-segnavia-composition-variable-value')).toBe('whole value')
  expect(attributes[0]?.has('data-segnavia-composition-continuation')).toBe(false)
  expect(attributes[1]?.has('data-segnavia-composition-continuation')).toBe(true)
})

test('aligns the final line and a forced-break line in an RTL paragraph', () => {
  const { doc } = fixture()
  const line = { start: 0, end: 0, wordSpacing: 1, ratio: 0, hyphen: false, forced: false }
  for (const alignment of ['center', 'end', 'start', 'justify']) {
    const output = paragraphLineNodes(
      doc.createElement('p'),
      [],
      [line, { ...line, forced: true }, line],
      doc,
      'rtl',
      { identity: 'data-identity', continuation: 'data-continuation', variableValue: 'data-variable-value', textAlignLast: alignment },
      doc.createRange(),
    )
    expect(output[0]?.style.cssText).toContain('text-align-last:justify')
    expect(output[1]?.style.cssText).toContain(`text-align-last:${alignment}`)
    expect(output[2]?.style.cssText).toContain(`text-align-last:${alignment}`)
    expect(output[2]?.dir).toBe('rtl')
  }
})

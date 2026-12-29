import { expect, test } from 'bun:test'
import { lineFragment, paragraphLineNodes } from './composer-paragraph-dom.ts'

test('builds line nodes without writing the source paragraph', () => {
  let replaced = false
  const paragraph = {
    querySelectorAll: () => [],
    replaceChildren: () => {
      replaced = true
    },
  } as unknown as Element
  const text = { nodeType: 3, data: 'one', parentElement: paragraph } as Text
  const doc = {
    createDocumentFragment: () => ({ append: () => undefined, querySelectorAll: () => [] }),
    createTextNode: (data: string) => ({ data }),
    createRange: () => ({}),
    createElement: () => ({
      style: { cssText: '' },
      setAttribute: () => undefined,
      append: () => undefined,
      dir: '',
    }),
  } as unknown as Document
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
  const paragraph = {}
  const inline = (tag: string, parentElement: object) => ({
    parentElement,
    cloneNode: () => ({
      child: '',
      append(child: string) {
        this.child = child
      },
      toString() {
        return `<${tag}>${this.child}</${tag.split(' ')[0]}>`
      },
    }),
  })
  const span = inline('span lang="he"', paragraph)
  const emphasis = inline('em', span)
  const text = { nodeType: 3, data: 'אב', parentElement: emphasis } as unknown as Text
  const other = { nodeType: 3, data: 'ג', parentElement: span } as unknown as Text
  const output: string[] = []
  const doc = {
    createDocumentFragment: () => ({ append: (child: string) => output.push(String(child)) }),
    createTextNode: (data: string) => data,
  } as unknown as Document
  const range = {
    setStart: () => undefined,
    setEnd: () => undefined,
    commonAncestorContainer: { ...span, nodeType: 1 },
    cloneContents: () => '<em>ב</em>ג',
  } as unknown as Range
  const tokens = [
    { kind: 'text', text: 'א', width: 1, node: text, start: 0, end: 1 },
    { kind: 'text', text: 'ב', width: 1, node: text, start: 1, end: 2 },
    { kind: 'text', text: 'ג', width: 1, node: other, start: 0, end: 1 },
  ] as const
  const line = { wordSpacing: 0, ratio: 0, hyphen: false, forced: false }
  lineFragment(tokens, { ...line, start: 0, end: 1 }, doc, range, paragraph as Element)
  lineFragment(tokens, { ...line, start: 1, end: 3 }, doc, range, paragraph as Element)
  expect(output).toEqual(['<span lang="he"><em>א</em></span>', '<span lang="he"><em>ב</em>ג</span>'])
})

import './prosemirror-environment.test-helper.ts'
import { expect, test } from 'bun:test'
import type { JSONContent } from '@tiptap/core'
import { Node } from '@tiptap/pm/model'
import { Marked } from 'marked'
import { richJsonAttrs } from './markdown-rich-json.ts'
import { joinLeadingHeading, splitLeadingHeading } from './markdown-title.ts'

const { listIsLoose, richSchema } = await import('./markdown-rich-extensions.ts')
const { parseRichDocument, saveRichDocument } = await import('./markdown-rich-save.ts')

const bodyTransform = { split: splitLeadingHeading, join: joinLeadingHeading }
const lockedFences = { articles: 'Generated list' }
const table = '| Name | Price |\n| --- | --- |\n| Seat | 10 |\n'
const mermaid = '```mermaid\nflowchart LR\nA-->B\n```\n'
const articles = '```articles\n```\n'
const alert = '> [!NOTE]\n> Keep the receipt.\n'
const directive = ':::section{audience=technical}\nShown to builders.\n:::\n'
const definition = 'See the [spec][foo].\n\n[foo]: /spec\n'
const comment = 'Before.\n\n<!-- not published -->\n\nAfter.\n'
const frontmatter = '---\ntitle: Pricing\n---\n\nThe fare.\n'
const leadingTitle = '# Product pricing\n\nThe fare is public.\n'
const wrapped = 'This paragraph is\nhard wrapped onto two lines.\n'
const blanks = 'First block.\n\n\n\nSecond block.\n'
const bulletList = '- Alpha\n- Beta\n'
const taskList = '- [x] Done\n- [ ] Pending\n'
const orderedList = '4. Fourth\n5. Fifth\n'
const nestedList = '- Parent\n  - Child\n- Sibling\n'
const fixtures = {
  table,
  mermaid,
  articles,
  alert,
  directive,
  definition,
  comment,
  frontmatter,
  leadingTitle,
  wrapped,
  blanks,
  bulletList,
  taskList,
  orderedList,
  nestedList,
}
const clone = (nodes: JSONContent[]) => structuredClone(nodes)

function setParagraphText(nodes: JSONContent[], text: string) {
  const paragraph = nodes.find((node) => node.type === 'paragraph')
  if (!paragraph) throw new Error('expected a paragraph')
  paragraph.content = [{ type: 'text', text }]
}

function isJsonContent(value: unknown): value is JSONContent {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function documentContent(value: unknown): JSONContent[] {
  if (!isJsonContent(value) || !Array.isArray(value.content)) throw new Error('expected JSON document content')
  return value.content.filter(isJsonContent)
}

function secondParagraph(nodes: JSONContent[]): JSONContent {
  const paragraph = nodes.filter((node) => node.type === 'paragraph')[1]
  if (!paragraph) throw new Error('expected the second paragraph')
  return paragraph
}

interface TextContent extends JSONContent {
  text: string
}

function isTextContent(value: JSONContent | undefined): value is TextContent {
  return value?.type === 'text' && typeof value.text === 'string'
}

function listText(nodes: JSONContent[], item: 'first' | 'last'): TextContent {
  const list = nodes[0]
  const listItem = item === 'first' ? list?.content?.[0] : list?.content?.at(-1)
  const text = listItem?.content?.[0]?.content?.find((node) => node.type === 'text')
  if (!isTextContent(text)) throw new Error(`expected the ${item} list item text`)
  return text
}

function hasLevelOneHeading(nodes: JSONContent[]): boolean {
  return nodes.some((node) => node.type === 'heading' && richJsonAttrs(node.attrs).level === 1)
}

function appendInline(nodes: JSONContent[], node: JSONContent): void {
  const content = nodes[0]?.content
  if (!content) throw new Error('expected inline content')
  content.push(node)
}

function listLoose(nodes: JSONContent[]): boolean | undefined {
  return richJsonAttrs(nodes[0]?.attrs).loose
}

function markedListLoose(token: unknown): boolean {
  if (!token || typeof token !== 'object' || Array.isArray(token)) return false
  const values = Object.entries(token)
  return values.find(([key]) => key === 'type')?.[1] === 'list' && values.find(([key]) => key === 'loose')?.[1] === true
}

function secondListParagraph(nodes: JSONContent[]): JSONContent {
  const paragraph = nodes[0]?.content?.[1]?.content?.[0]
  if (!paragraph) throw new Error('expected the second list item paragraph')
  return paragraph
}

const leadingHeadingCases = ['# Product pricing\n\nThe fare is public.\n', '\n# Product pricing\nThe fare is public.\n']
const silentCases = ['<!-- not published -->', '[foo]: /spec'].flatMap((silent) => [
  [`First.\n\n${silent}\n\nSecond.\n`, `First.\n\n${silent}\n\nSecond changed.\n`],
  [`First.\n\nSecond.\n\n${silent}\n`, `First.\n\nSecond changed.\n\n${silent}\n`],
  [`First.\n\nSecond.\n\n${silent}\n\nThird.\n`, `First.\n\nSecond changed.\n\n${silent}\n\nThird.\n`],
])
const looseCases = [
  '- Alpha\n\n- Beta\n',
  '1. One\n\n2. Two\n',
  '- [x] Done\n\n- [ ] Pending\n',
  '- אלף\n\n- בית\n',
  '1. אחד\n\n2. שניים\n',
  '- [x] בוצע\n\n- [ ] ממתין\n',
]
const tightCases = [
  '1. a\n   ```\n   x\n\n   y\n   ```\n2. b\n',
  '- a\n  ```\n  x\n\n  y\n  ```\n- b\n',
  '- Parent\n  - Child\n\n    continuation\n  - Other child\n- Sibling\n',
  '- אב\n  - ילד\n\n    המשך\n  - ילד אחר\n- אח\n',
]
const loosenessCases = [
  '- Alpha\n- Beta\n',
  '1. One\n2. Two\n',
  '- [x] Done\n- [ ] Pending\n',
  '- אלף\n- בית\n',
  '- [x] Done\n\n- [ ] Pending\n',
  '- [x] First paragraph\n\n  Second paragraph\n- [ ] Pending\n',
  '- [x] Done\n- [ ] Pending\n\n',
  ...tightCases.slice(0, 3),
]

test.each(Object.entries(fixtures))('saves reference fixture %s byte-for-byte without edits', (_name, markdown) => {
  expect(saveRichDocument(markdown, parseRichDocument(markdown))).toBe(markdown)
})

test('editing one paragraph changes only that paragraph', () => {
  const rest = `${mermaid}\n${alert}\n${table}\n<!-- not published -->\n\n[foo]: /spec\n`
  const markdown = `Alpha line.\n\n${rest}`
  const nodes = clone(parseRichDocument(markdown))
  setParagraphText(nodes, 'Alpha line extra.')
  expect(saveRichDocument(markdown, nodes)).toBe(`Alpha line extra.\n\n${rest}`)
})

test('labeled fences stay locked beside an edit', () => {
  const fence = '```articles\n```'
  const markdown = `Intro line.\n\n${fence}\n`
  const nodes = clone(parseRichDocument(markdown, { lockedFences }))
  expect(nodes[1]).toEqual({ type: 'lockedBlock', attrs: { source: fence, label: 'Generated list', dir: 'auto' } })
  setParagraphText(nodes, 'Intro line changed.')
  expect(saveRichDocument(markdown, nodes, { lockedFences })).toBe(`Intro line changed.\n\n${fence}\n`)
})

test('deleting and inserting blocks preserves their neighbors', () => {
  const markdown = 'Left wrap\nstays.\n\nRight wrap\nstays.\n'
  const deleted = clone(parseRichDocument(markdown)).filter((_, index) => index !== 1)
  expect(saveRichDocument(markdown, deleted)).toBe('Left wrap\nstays.\n')
  const inserted = clone(parseRichDocument(markdown))
  inserted.splice(1, 0, { type: 'paragraph', content: [{ type: 'text', text: 'Inserted.' }] })
  expect(saveRichDocument(markdown, inserted)).toBe('Left wrap\nstays.\n\nInserted.\n\nRight wrap\nstays.\n')
})

test('ampersands and schema-default nodes survive an edit', () => {
  const rest = `${table}\nSee [the spec](https://example.com/spec).\n\n1. one\n2. two\n`
  const markdown = `A & B together.\n\n${rest}`
  const nodes = documentContent(Node.fromJSON(richSchema(), { type: 'doc', content: parseRichDocument(markdown) }).toJSON())
  setParagraphText(nodes, 'A & B together still.')
  expect(saveRichDocument(markdown, nodes)).toBe(`A & B together still.\n\n${rest}`)
})

test.each(leadingHeadingCases)('keeps a repository leading heading outside the document for %s', (markdown) => {
  const nodes = parseRichDocument(markdown, { bodyTransform })
  expect(hasLevelOneHeading(nodes)).toBe(false)
  const edited = clone(nodes)
  setParagraphText(edited, 'The fare is public now.')
  expect(saveRichDocument(markdown, edited, { bodyTransform })).toContain('# Product pricing\n')
})

test('an inline image survives editing its paragraph', () => {
  const markdown = 'Before ![alt](https://example.com/p.png) after.\n'
  const nodes = clone(parseRichDocument(markdown))
  appendInline(nodes, { type: 'text', text: ' More.' })
  expect(saveRichDocument(markdown, nodes)).toContain('![alt](https://example.com/p.png)')
})

test.each(silentCases)('keeps a silent block in position for %s', (markdown, expected) => {
  const nodes = clone(parseRichDocument(markdown))
  secondParagraph(nodes).content = [{ type: 'text', text: 'Second changed.' }]
  expect(saveRichDocument(markdown, nodes)).toBe(expected)
})

test('editing one list item preserves its untouched siblings', () => {
  const markdown = '- Alpha\n- Beta\n- Gamma\n'
  const nodes = clone(parseRichDocument(markdown))
  const second = secondListParagraph(nodes)
  second.content = [{ type: 'text', text: 'Beta changed' }]
  expect(saveRichDocument(markdown, nodes)).toBe('- Alpha\n- Beta changed\n- Gamma\n')
})

test.each(looseCases)('keeps loose list %s loose when edited', (markdown) => {
  const nodes = clone(parseRichDocument(markdown))
  expect(listLoose(nodes)).toBe(true)
  const firstText = listText(nodes, 'first')
  firstText.text += ' changed'
  const saved = saveRichDocument(markdown, nodes)
  expect(saved).toContain('\n\n')
  expect(listLoose(parseRichDocument(saved))).toBe(true)
})

test.each(loosenessCases)('matches marked list looseness for %s', (source) => {
  const lexer = new Marked()
  const ordinary = source.replace(/(\s*[-+*]\s+)\[[ xX]\]\s+/g, '$1')
  const token = lexer.lexer(ordinary)[0]
  expect(listIsLoose(source)).toBe(markedListLoose(token))
})

test.each(tightCases)('keeps blank lines in nested list %s tight', (markdown) => {
  const nodes = clone(parseRichDocument(markdown))
  expect(listLoose(nodes)).toBe(false)
  const lastText = listText(nodes, 'last')
  lastText.text += ' changed'
  const saved = saveRichDocument(markdown, nodes)
  expect(saved).not.toMatch(/(?:```\n|- Other child\n)\n(?:2\. b|- Sibling)/)
  expect(listLoose(parseRichDocument(saved))).toBe(false)
})

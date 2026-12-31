import { expect, test } from 'bun:test'
import { Document, type DocumentInput, StyleSheet } from '@segnavia/format'
import { applyLanguageStyles } from './language-styles.ts'
import { resolveEdition } from './resolve-edition.ts'
import { assetOriginRefusals, elements, parse, sanitize, serialize } from './sanitize.ts'

const directionTypes = [{ name: 'do', marker: 'א', style: 'detail' }, { name: 'thought' }, { name: 'action' }]
const input = (html: string): DocumentInput => ({
  type: 'document',
  kind: 'page',
  settings: { lang: 'he' },
  directionTypes,
  children: [{ type: 'page', body: { html } }],
})
const item = (type: string, content: string, tag = 'p') =>
  `<${tag} data-segnavia-role="direction" data-segnavia-type="${type}">${content}</${tag}>`

function rendered(document: Document) {
  const page = resolveEdition(document).children[0]
  if (page?.type !== 'page' || !page.body || !('html' in page.body)) throw new Error('Expected a page with HTML')
  return elements(parse(page.body.html).children)
}

test('validates declarations and role references at parse', () => {
  expect(Document.parse({ ...input(''), directionLayout: {} }).directionLayout).toEqual({
    arrangement: 'columns',
    columns: 3,
    centerWhenSingle: true,
  })
  expect(() => Document.parse(input(item('other', 'x')))).toThrow('Undeclared direction type')
  expect(() => Document.parse(input('<p data-segnavia-role="other">x</p>'))).toThrow('Unknown role')
  expect(() => Document.parse({ ...input(''), directionLayout: { columns: 7 } })).toThrow()
  expect(() => Document.parse({ ...input(''), directionLayout: { unevenLimit: 1 } })).toThrow()
})

test('picture markers use the normal image policy and inherit the line height by default', () => {
  const marker = { src: 'data:image/png;base64,AA==', alt: 'A flag' }
  const picture = (value: typeof marker & { height?: { value: number; unit: 'pt' } }) =>
    Document.parse({ ...input(item('do', 'Read')), directionTypes: [{ name: 'do', marker: value }] })
  const nodes = rendered(picture(marker))
  const bdi = nodes.find((node) => node.name === 'bdi')
  expect(bdi?.attribs['data-segnavia-direction-marker']).toBe('')
  expect(nodes.find((node) => node.name === 'img')?.attribs).toMatchObject(marker)
  expect(nodes.find((node) => node.name === 'img')?.attribs['style']).toContain('block-size:1lh')
  const sized = rendered(picture({ ...marker, height: { value: 9, unit: 'pt' } }))
  expect(sized.find((node) => node.name === 'img')?.attribs['style']).toContain('block-size:9pt')
  expect(() => picture({ ...marker, alt: ' ' })).toThrow()
  const src = 'https://invalid.example/flag.png'
  const html = serialize(rendered(picture({ ...marker, src })).slice(0, 1))
  expect(assetOriginRefusals(html)).toEqual(assetOriginRefusals(`<img src="${src}">`))
  expect(assetOriginRefusals(html)).toMatchObject([{ kind: 'image', url: src }])
  expect(sanitize(html)).not.toContain(src)
})

test('rules follow the table reset and span balanced sets only when directions share columns', () => {
  const width = { value: 1, unit: 'pt' } as const
  const directionLayout = {
    ruleAbove: { color: { token: 'ink' }, width, offset: { value: 3, unit: 'pt' as const } },
    ruleBelow: { color: '#123', width },
  }
  const layout = (html: string) => rendered(Document.parse({ ...input(html), directionLayout }))
  const first = item('do', 'Read')
  const table = layout(first + item('thought', 'Think'))[0]
  const balanced = layout(first + first)[0]
  expect(table?.name).toBe('table')
  expect(table?.attribs['style']).toContain('border:0!important')
  expect(balanced?.attribs['data-columns']).toBe('2')
  for (const set of [table, balanced]) {
    expect(set?.attribs['style']).toEndWith(
      'border-block-start:1pt solid var(--segnavia-color-ink)!important;padding-block-start:3pt!important;' +
        'border-block-end:1pt solid #123!important;padding-block-end:0!important;',
    )
  }
  for (const html of [first, `<div data-columns="2">${first}${first}</div>`]) {
    expect(layout(html).some((node) => node.attribs['data-segnavia-direction-rules'] !== undefined)).toBe(false)
  }
})

test('stacks items by declaration order and keeps markers isolated in RTL', () => {
  const html = `${item('thought', 'one')} \n<!-- gap -->${item('do', 'two')}${item('thought', 'three')}`
  const nodes = rendered(Document.parse({ ...input(html), directionLayout: { unevenLimit: 2 } }))
  const table = nodes.find((node) => node.name === 'table')
  expect(table?.attribs['role']).toBe('presentation')
  expect(table?.attribs['data-segnavia-uneven-limit']).toBe('2')
  expect(nodes.filter((node) => node.name === 'td')).toHaveLength(2)
  const blocks = nodes.filter((node) => node.name === 'p')
  expect(blocks.map((node) => node.attribs['data-segnavia-type'])).toEqual(['do', 'thought', 'thought'])
  expect(blocks[0]?.attribs['dir']).toBe('rtl')
  expect(blocks[0]?.attribs['class']).toBe('segnavia-style-detail')
  expect(nodes.find((node) => node.name === 'bdi')?.attribs['dir']).toBe('rtl')
})

test('uses the surviving edition for sets and checks empty inline content before the marker', () => {
  const html =
    item('do', '<span data-segnavia-condition="extra">detail</span>', 'span') +
    item('thought', 'first') +
    '<p data-segnavia-condition="extra">gap</p>' +
    item('do', '<img src="icon.png">')
  const nodes = rendered(
    Document.parse({
      ...input(html),
      conditions: [{ type: 'condition', name: 'extra' }],
      editions: [{ type: 'edition', name: 'base', conditions: [] }],
      defaultEdition: 'base',
    }),
  )
  expect(nodes.filter((node) => node.name === 'table')).toHaveLength(1)
  expect(nodes.filter((node) => 'data-segnavia-empty-direction' in node.attribs).map((node) => node.name)).toEqual(['span'])
})

test('centers singles, balances one type and honours a wrapping stack override', () => {
  const single = item('do', 'a')
  expect(rendered(Document.parse(input(single)))[0]?.attribs['style']).toContain('text-align:center')
  expect(rendered(Document.parse(input(single + single)))[0]?.attribs['data-columns']).toBe('2')
  const stack = rendered(Document.parse(input(`<div data-columns="1">${single}${item('thought', 'b')}</div>`)))
  expect(stack.some((node) => node.name === 'table')).toBe(false)
  expect(stack[0]?.attribs['data-columns']).toBeUndefined()
})

test('a six-column set leaves the column count to the surface', () => {
  const html = item('do', 'a').repeat(6)
  const [set] = rendered(Document.parse({ ...input(html), directionLayout: { columns: 6 } }))
  expect(set?.attribs['data-columns']).toBe('6')
  expect(set?.attribs['style']).toBeUndefined()
})

test('embedded content counts without descendant text', () => {
  const html = item('do', '<svg><path/></svg>') + item('do', '<canvas></canvas>')
  expect(rendered(Document.parse(input(html))).some((node) => 'data-segnavia-empty-direction' in node.attribs)).toBe(false)
})

test('balances excess types in declaration order and allows centering to be disabled', () => {
  const html = item('action', 'one') + item('thought', 'two') + item('do', 'three')
  const nodes = rendered(Document.parse({ ...input(html), directionLayout: { columns: 2 } }))
  expect(nodes[0]?.attribs['data-columns']).toBe('2')
  expect(nodes.filter((node) => node.name === 'p').map((node) => node.attribs['data-segnavia-type'])).toEqual(['do', 'thought', 'action'])
  const single = rendered(Document.parse({ ...input(item('do', 'one')), directionLayout: { centerWhenSingle: false } }))
  expect(single[0]?.attribs['style']).toBeUndefined()
})

test('leaves marked directions where they are in a flow arrangement', () => {
  const html = item('do', 'one') + item('thought', 'two') + '<p>between</p>' + item('do', 'three')
  const nodes = rendered(Document.parse({ ...input(html), directionLayout: { arrangement: 'flow' } }))
  expect(nodes.map((node) => node.name).filter((name) => name !== 'bdi')).toEqual(['p', 'p', 'p', 'p'])
  expect(nodes.map((node) => node.attribs['style']).filter(Boolean)).toEqual([])
  expect(nodes[0]?.attribs['class']).toBe('segnavia-style-detail')
})

test('a picture marker is centered on its line and takes a baseline shift either way', () => {
  const style = (extra: { baselineShift?: { value: number; unit: 'pt' } }) => {
    const marker = { src: 'data:image/png;base64,AA==', alt: 'A flag', height: { value: 6, unit: 'pt' }, ...extra }
    const document = Document.parse({ ...input(item('do', 'Read')), directionTypes: [{ name: 'do', marker }] })
    return rendered(document).find((node) => node.name === 'img')?.attribs['style']
  }
  expect(style({})).toContain('margin-block-start:max(0px,calc((1lh - 6pt) / 2))')
  expect(style({})).not.toContain('object-position')
  expect(style({ baselineShift: { value: 2, unit: 'pt' } })).toContain('overflow:visible!important;object-position:50% calc(50% - 2pt)')
  expect(style({ baselineShift: { value: -2, unit: 'pt' } })).toContain('overflow:visible!important;object-position:50% calc(50% - -2pt)')
})

test('decorates leaf list items and cells, skipping structural and nested blocks', () => {
  const ruleAbove = { width: { value: 1, unit: 'pt' }, color: '#123' }
  const style = StyleSheet.parse({ textStyles: { body: { kind: 'paragraph', marker: '•', ruleAbove } } })
  const attr = 'class="segnavia-style-body"'
  const input =
    `<div ${attr}><section><p>Nested</p></section></div><ul ${attr}><li ${attr}>Item</li></ul>` +
    `<table ${attr}><tbody ${attr}><tr ${attr}><td ${attr}>Cell</td><td ${attr}><p>Nested</p></td></tr></tbody></table>`
  const result = applyLanguageStyles(input, { style })
  expect(result.match(/data-segnavia-paragraph-marker/g)).toHaveLength(2)
  expect(result.match(/data-segnavia-paragraph-rules/g)).toHaveLength(2)
  for (const tag of ['li', 'td']) expect(result).toContain(`<${tag} ${attr} data-segnavia-paragraph-rules="start">`)
})

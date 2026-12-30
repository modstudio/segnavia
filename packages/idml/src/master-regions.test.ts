import { expect, test } from 'bun:test'
import { bookFromDocument } from '@segnavia/format'
import { importIdml } from './import.ts'
import { testZip } from './zip.test-helper.ts'

interface Frame {
  id: string
  x: [number, number]
  y: [number, number]
}

interface Master {
  id: string
  applies?: string
  margin?: number
  /** Frames on the left-hand and right-hand master pages, in page coordinates. */
  left?: Frame[]
  right?: Frame[]
}

interface BodyPage {
  id: string
  master: string
  hidden?: boolean
}

function page(id: string, x: number, margin: number, attributes = ''): string {
  const edges = ['Top', 'Bottom', 'Left', 'Right'].map((edge) => `${edge}="${String(margin)}"`).join(' ')
  const geometry = `GeometricBounds="0 0 100 100" ItemTransform="1 0 0 1 ${String(x)} 0"`
  return `<Page Self="${id}"${attributes} ${geometry}><MarginPreference ${edges}/></Page>`
}

function textFrame(name: string, offset: number, { x, y }: Frame): string {
  const anchors = [0, 1].map((index) => `<PathPointType Anchor="${String(x[index])} ${String(y[index])}"/>`).join('')
  const attributes = `Self="${name}-frame" ParentStory="${name}" ItemTransform="1 0 0 1 ${String(offset)} 0"`
  return `<TextFrame ${attributes}><PathGeometry>${anchors}</PathGeometry></TextFrame>`
}

function story(id: string) {
  const range = `<CharacterStyleRange><Content>${id}</Content></CharacterStyleRange>`
  return { name: `Stories/${id}.xml`, content: `<Story Self="${id}"><ParagraphStyleRange>${range}</ParagraphStyleRange></Story>` }
}

function masterXml({ id, applies, margin = 10, left = [], right = [] }: Master): string {
  const applied = applies ? ` AppliedMaster="${applies}"` : ''
  const pages = `${page(`${id}-left`, 0, margin, applied)}${page(`${id}-right`, 100, margin, applied)}`
  const leftFrames = left.map((frame) => textFrame(frame.id, 0, frame))
  const frames = [...leftFrames, ...right.map((frame) => textFrame(frame.id, 100, frame))]
  return `<MasterSpread Self="${id}" Name="${id}">${pages}${frames.join('')}</MasterSpread>`
}

function bodyPage({ id, master, hidden }: BodyPage, index: number): string {
  const visibility = hidden ? ' ShowMasterItems="false"' : ''
  return page(id, index * 100, 10, ` AppliedMaster="${master}"${visibility}`)
}

function designMap(masters: Master[], binding: string): string {
  const preferences = `<DocumentPreference PageWidth="100" PageHeight="100" FacingPages="true" PageBinding="${binding}"/>`
  const sources = masters.map(({ id }) => `<idPkg:MasterSpread src="MasterSpreads/${id}.xml"/>`).join('')
  const margins = '<MarginPreference Top="10" Bottom="10" Left="10" Right="10"/>'
  return `<Document Self="regions">${preferences}${margins}<idPkg:Spread src="Spreads/body.xml"/>${sources}</Document>`
}

async function imported(masters: Master[], pages: BodyPage[], binding = 'LeftToRight') {
  const body = pages.map(bodyPage).join('')
  const frames = pages.map((_, index) => textFrame('body-story', index * 100, { id: 'body-story', x: [20, 80], y: [20, 80] }))
  const stories = masters.flatMap(({ left = [], right = [] }) => [...left, ...right].map(({ id }) => story(id)))
  const result = await importIdml(
    await testZip([
      { name: 'mimetype', content: 'application/vnd.adobe.indesign-idml-package' },
      { name: 'designmap.xml', content: designMap(masters, binding) },
      { name: 'Spreads/body.xml', content: `<Spread Self="body">${body}${frames.join('')}</Spread>` },
      ...masters.map((master) => ({ name: `MasterSpreads/${master.id}.xml`, content: masterXml(master) })),
      story('body-story'),
      ...stories,
    ]),
  )
  const book = bookFromDocument(result.document)
  const parent = (name: string) => book.parentPages.find((candidate) => candidate.name === name)
  return { ...result, book, parent, css: book.style?.css ?? '' }
}

const head = (id: string): Frame => ({ id, x: [20, 80], y: [2, 8] })
const bodyPages = (master: string): BodyPage[] => [
  { id: 'one', master },
  { id: 'two', master },
]

test('a child with the base margins inherits a region it adds nothing to', async () => {
  const masters: Master[] = [
    { id: 'base', left: [head('verso-head')], right: [head('recto-head')] },
    { id: 'child', applies: 'base', right: [{ id: 'child-foot', x: [20, 80], y: [92, 98] }] },
  ]
  const { parent } = await imported(masters, bodyPages('child'))
  expect(parent('idml-child-recto')?.basedOn).toBe('idml-base-recto')
  expect(parent('idml-child-recto')?.regions).not.toHaveProperty('head')
  expect(parent('idml-child-recto')?.regions).toHaveProperty('foot')
  expect(parent('idml-child-verso')?.regions).toEqual({})
  expect(parent('idml-base-recto')?.regions['head']?.html).toContain('recto-head')
})

test('an empty region hides a base region the child margins do not hold', async () => {
  const masters: Master[] = [
    { id: 'base', right: [head('recto-head')] },
    { id: 'child', applies: 'base', margin: 5 },
  ]
  const { parent } = await imported(masters, bodyPages('child'))
  expect(parent('idml-child-recto')?.regions['head']?.html).toBe('<div class="idml-master-region"></div>')
})

test('a corner frame belongs to the head or the foot, not to a side region', async () => {
  const master: Master = {
    id: 'corner',
    right: [
      { id: 'top-corner', x: [1, 8], y: [2, 8] },
      { id: 'bottom-corner', x: [92, 98], y: [92, 98] },
    ],
  }
  const { parent } = await imported([master], bodyPages('corner'))
  const regions = parent('idml-corner-recto')?.regions
  expect(regions).toHaveProperty('head.edge', 'blockStart')
  expect(regions?.['head']?.html).toContain('top-corner')
  expect(regions).toHaveProperty('foot.edge', 'blockEnd')
  expect(regions?.['foot']?.html).toContain('bottom-corner')
  expect(regions).not.toHaveProperty('inside')
  expect(regions).not.toHaveProperty('outside')
})

test.each([
  { binding: 'LeftToRight', rightName: 'idml-side-recto', leftName: 'idml-side-verso', inside: '0.352778mm', outside: '0.705556mm' },
  { binding: 'RightToLeft', rightName: 'idml-side-verso', leftName: 'idml-side-recto', inside: '1.411111mm', outside: '1.058333mm' },
])('places margin frames in inside and outside regions with $binding binding', async (sides) => {
  const { binding, rightName, leftName, inside, outside } = sides
  const master: Master = {
    id: 'side',
    // The left-hand page binds on its right.
    left: [{ id: 'left-inside', x: [91, 96], y: [30, 60] }],
    right: [{ id: 'right-outside', x: [92, 97], y: [30, 60] }],
  }
  const { parent, css, report } = await imported([master], bodyPages('side'), binding)
  expect(parent(leftName)?.regions['inside']?.edge).toBe('inlineStart')
  expect(parent(leftName)?.regions['inside']?.html).toContain('left-inside')
  expect(parent(rightName)?.regions['outside']?.edge).toBe('inlineEnd')
  expect(parent(rightName)?.regions['outside']?.html).toContain('right-outside')
  expect(css).toContain(`inset-inline-start:${inside};inline-size:1.763889mm;inset-block-start:7.055556mm`)
  expect(css).toContain(`inset-inline-start:${outside};inline-size:1.763889mm;inset-block-start:7.055556mm`)
  expect(report.unsupportedElements).not.toHaveProperty('master TextFrame')
})

test('reports a spread of hidden and shown pages that one parent cannot carry', async () => {
  const pages: BodyPage[] = [
    { id: 'first', master: 'base' },
    { id: 'shown-verso', master: 'base' },
    { id: 'recto', master: 'base', hidden: true },
    { id: 'hidden-verso', master: 'base', hidden: true },
    { id: 'recto-again', master: 'base', hidden: true },
    { id: 'shown-again', master: 'base' },
  ]
  const { report, parent } = await imported([{ id: 'base', right: [head('recto-head')] }], pages)
  expect(report.locations['element:Page ShowMasterItems']).toEqual(['shown-again', 'hidden-verso'])
  expect(parent('idml-base-recto-bare')?.regions).toEqual({})
  expect(report.mixedMasterChapters).toEqual([])
})

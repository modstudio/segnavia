import { describe, expect, test } from 'bun:test'
import { type BookItem, bookFromDocument, isPart } from '@segnavia/format'
import { bookDocument } from '@segnavia/html'
import { importIdml } from './import.ts'
import type { IdmlAnswers, IdmlAssetMap } from './types.ts'
import { testZip } from './zip.test-helper.ts'

const at = (page: number) => `ItemTransform="1 0 0 1 ${String(page * 100)} 0"`

function box(low: number, high: number): string {
  const corners = [
    [low, low],
    [high, low],
    [high, high],
    [low, high],
  ]
  const points = corners.map((corner) => `<PathPointType Anchor="${corner.join(' ')}"/>`).join('')
  return `<PathGeometry><GeometryPathType PathOpen="false"><PathPointArray>${points}</PathPointArray></GeometryPathType></PathGeometry>`
}

const polygon = (page: number, fill = 'Swatch/Black') => `<Polygon FillColor="${fill}" ${at(page)}>${box(20, 40)}</Polygon>`

function link(page: number): string {
  const image = `<Image><Link LinkResourceURI="file:art${String(page)}.png"/></Image>`
  return `<Rectangle ${at(page)}>${box(10, 60)}${image}</Rectangle>`
}

const text = (page: number, story: string) => `<TextFrame ParentStory="${story}" ${at(page)}>${box(10, 90)}</TextFrame>`

function section(id: string, page: number, style: string): string {
  const start = `Self="${id}" PageStart="p${String(page)}" ContinueNumbering="false" PageNumberStart="1"`
  const properties = `<Properties><PageNumberStyle type="enumeration">${style}</PageNumberStyle></Properties>`
  return `<Section ${start}>${properties}</Section>`
}

const DESIGN_MAP = [
  '<DocumentPreference PageWidth="100" PageHeight="100" FacingPages="true" PageBinding="LeftToRight"/>',
  '<MarginPreference Top="10" Bottom="10" Left="10" Right="10"/>',
  '<idPkg:Spread src="Spreads/s.xml"/><idPkg:MasterSpread src="MasterSpreads/m.xml"/>',
].join('')

interface Fixture {
  pages: string[]
  items: string
  stories: string[]
  /** The place of the page the body's arabic numbering restarts on. */
  boundary?: number
  /** Further design map elements. */
  declared?: string
}

async function fixture({ pages, items, stories, boundary, declared = '' }: Fixture) {
  const sections = boundary === undefined ? '' : section('front', 0, 'UpperRoman') + section('body', boundary, 'Arabic')
  const spread = pages.map((attributes, index) => {
    return `<Page Self="p${String(index)}" GeometricBounds="0 0 100 100" ${attributes} ${at(index)}/>`
  })
  const master = '<MasterSpread Self="m" Name="A"><Page Self="mp" GeometricBounds="0 0 100 100"/></MasterSpread>'
  return testZip([
    { name: 'mimetype', content: 'application/vnd.adobe.indesign-idml-package' },
    { name: 'designmap.xml', content: `<Document Self="art">${DESIGN_MAP}${declared}${sections}</Document>` },
    { name: 'Spreads/s.xml', content: `<Spread Self="s">${spread.join('')}${items}</Spread>` },
    { name: 'MasterSpreads/m.xml', content: master },
    ...stories.map((story) => ({
      name: `Stories/${story}.xml`,
      content: `<Story Self="${story}"><ParagraphStyleRange><Content>${story} text</Content></ParagraphStyleRange></Story>`,
    })),
  ])
}

// Every fixture answers that the book has no parts unless a test says otherwise.
async function imported(book: Fixture, asset?: IdmlAssetMap, answers: IdmlAnswers = { parts: { none: true } }) {
  return importIdml(await fixture(book), { answers, ...(asset ? { asset } : {}) })
}

// A page of its own reads as its markup, and a flowing chapter as 'chapter'.
function read(entry: BookItem): string {
  return 'kind' in entry && entry.kind === 'designed' ? entry.pages.map((page) => page.html).join('') : 'chapter'
}

function childrenOf(entry: BookItem | undefined): BookItem[] {
  return entry && isPart(entry) ? entry.children : []
}

const lowered = (result: Awaited<ReturnType<typeof importIdml>>) => bookFromDocument(result.document)

describe('pages no story reaches', () => {
  test('keeps an art page and a blank page as front matter in its own numbering', async () => {
    const pages = ['AppliedMaster="m"', 'AppliedMaster="m" ShowMasterItems="false"', '']
    const result = await imported(
      { pages, items: link(0) + text(2, 'story'), stories: ['story'], boundary: 2 },
      (uri) => `<span>${uri.slice('file:'.length)}</span>`,
    )
    const book = lowered(result)

    const [art, blank, ...rest] = book.frontMatter.map(read)
    expect(art).toContain('inset-inline-start:10pt;inline-size:50pt')
    expect(art).toContain('>art0.png</span>')
    expect([blank, ...rest]).toEqual([''])
    expect(book.body.map(read)).toEqual(['chapter'])
    expect(result.document.numbering).toEqual({ frontMatter: 'roman-upper', body: 'arabic' })
    expect(book.frontMatter).toMatchObject([{ opens: 'any' }, { opens: 'any', parentRules: [{ parent: 'idml-a-recto-bare' }] }])
    expect(result.report.unsupportedElements['link']).toBeUndefined()
    // The blank page is still a page once the book is laid into a document.
    expect(bookDocument(book).html.match(/data-segnavia-designed-page="1"/g)).toHaveLength(2)
  })

  test('adds a page with art after the body starts, and no blank one', async () => {
    const items = text(0, 'one') + polygon(1) + text(3, 'two')
    const result = await imported({ pages: ['', '', '', ''], items, stories: ['one', 'two'] })

    expect(lowered(result).frontMatter).toEqual([])
    const [first, art, ...rest] = lowered(result).body.map(read)
    expect(art).toContain('<svg')
    expect([first, ...rest]).toEqual(['chapter', 'chapter'])
    expect(result.report.unsupportedElements['polygon art group']).toBeUndefined()
  })

  test('draws nothing hidden, and keeps the page it leaves blank only before the body', async () => {
    const hidden = (page: number) => `<Group Visible="false">${polygon(page)}${link(page)}</Group>`
    const items = hidden(0) + text(1, 'story') + hidden(2)
    const result = await imported({ pages: ['', '', ''], items, stories: ['story'] }, () => '<span>art</span>')

    expect(lowered(result).body.map(read)).toEqual(['', 'chapter'])
    expect(result.report.unmappedFeatures['hiddenItem']).not.toBeEmpty()
  })

  test('keeps a page whose art cannot be drawn and reports what was lost', async () => {
    const items = link(0) + polygon(1, 'Swatch/None') + text(2, 'story')
    const result = await imported({ pages: ['', '', ''], items, stories: ['story'] })

    expect(lowered(result).body).toHaveLength(3)
    expect(result.report.unsupportedElements).toMatchObject({ link: 1, 'unfilled Polygon': 1 })
  })

  test('reports art on a page inside a flowing chapter', async () => {
    const items = text(0, 'story') + polygon(1) + text(2, 'story')
    const result = await imported({ pages: ['', '', ''], items, stories: ['story'] })

    expect(lowered(result).body.map(read)).toEqual(['chapter'])
    expect(result.report.unsupportedElements['polygon art group']).toBe(1)
  })

  test('leads the parts with the front pages', async () => {
    const items = polygon(0) + text(1, 'one') + polygon(2) + text(3, 'two')
    const book = { pages: ['', '', '', ''], items, stories: ['one', 'two'], boundary: 1 }
    const result = await imported(book, undefined, { parts: { pages: ['p1'] }, titles: { firstParagraph: true } })

    expect(lowered(result).frontMatter).toHaveLength(1)
    expect(lowered(result).frontMatter.map(read).join('')).toContain('<svg')
    const [part, ...rest] = lowered(result).body
    expect(rest).toEqual([])
    const held = childrenOf(part)
    expect(held).toHaveLength(2)
    expect(held.map(read).join('')).toContain('<svg')
  })

  test('counts art on a hidden layer and hidden shapes as nothing shown, and keeps an unsupported shape', async () => {
    const declared = '<Layer Self="h" Name="Old draft" Visible="false"/>'
    const draft = (page: number) => `<Polygon ItemLayer="h" FillColor="Swatch/Black" ${at(page)}>${box(20, 40)}</Polygon>`
    const oval = (page: number, layer = '') => `<Oval ${layer} ${at(page)}>${box(20, 40)}</Oval>`
    const items = draft(0) + text(1, 'story') + draft(2) + oval(3, 'ItemLayer="h"') + oval(4)
    const result = await imported({ pages: ['', '', '', '', ''], items, stories: ['story'], declared })

    const [before, chapter, unsupported, ...rest] = lowered(result).body.map(read)
    expect(before).toContain('data-segnavia-condition="layer:Old-draft"')
    expect([chapter, unsupported, ...rest]).toEqual(['chapter', ''])
    expect(result.report.unsupportedElements).toMatchObject({ 'polygon art group': 1, Oval: 2 })
  })
})

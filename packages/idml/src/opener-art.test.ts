import { describe, expect, test } from 'bun:test'
import { bookFromDocument } from '@segnavia/format'
import { bookDocument } from '@segnavia/html'
import { importIdml, inspectIdml } from './import.ts'
import type { IdmlAnswers, IdmlAssetMap, IdmlImportOptions } from './types.ts'
import { testZip } from './zip.test-helper.ts'

const corners = (left: number, top: number, right: number, bottom: number) =>
  [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom],
  ]
    .map((point) => `<PathPointType Anchor="${point.join(' ')}"/>`)
    .join('')
const geometry = (left: number, top: number, right: number, bottom: number) => {
  const points = `<PathPointArray>${corners(left, top, right, bottom)}</PathPointArray>`
  return `<PathGeometry><GeometryPathType PathOpen="false">${points}</GeometryPathType></PathGeometry>`
}
const frame = (story: string, top: number, bottom: number) =>
  `<TextFrame ParentStory="${story}">${geometry(10, top, 90, bottom)}</TextFrame>`
const polygon = (left: number, fill = 'Swatch/Black') => `<Polygon FillColor="${fill}">${geometry(left, 10, left + 20, 30)}</Polygon>`
const link = `<Rectangle>${geometry(20, 30, 60, 50)}<Image><Link LinkResourceURI="file:art.png"/></Image></Rectangle>`
const paragraph = (style: string, text: string) =>
  `<ParagraphStyleRange AppliedParagraphStyle="ParagraphStyle/${style}">` +
  `<CharacterStyleRange><Content>${text}</Content><Br/></CharacterStyleRange></ParagraphStyleRange>`
const style = (name: string) => `<ParagraphStyle Self="ParagraphStyle/${name}" Name="${name}"/>`

const DESIGN_MAP =
  '<Document Self="d"><DocumentPreference PageWidth="100" PageHeight="200" FacingPages="false"/>' +
  '<MarginPreference Top="5" Bottom="5" Left="5" Right="5"/><idPkg:Spread src="Spreads/s.xml"/></Document>'

async function fixture(art: string, header = paragraph('Heading', 'The title') + paragraph('Body', 'Under the title'), declared = '') {
  const items = frame('head', 60, 70) + frame('body', 80, 190) + art
  return testZip([
    { name: 'mimetype', content: 'application/vnd.adobe.indesign-idml-package' },
    { name: 'designmap.xml', content: DESIGN_MAP.replace('</Document>', `${declared}</Document>`) },
    {
      name: 'Resources/Styles.xml',
      content: `<idPkg:Styles><RootParagraphStyleGroup>${style('Heading')}${style('Body')}</RootParagraphStyleGroup></idPkg:Styles>`,
    },
    {
      name: 'Spreads/s.xml',
      content: `<Spread Self="s"><Page Self="p1" Name="1" GeometricBounds="0 0 200 100"/>${items}</Spread>`,
    },
    { name: 'Stories/head.xml', content: `<Story Self="head">${header}</Story>` },
    {
      name: 'Stories/body.xml',
      content: `<Story Self="body">${paragraph('Body', 'a much longer body story than its header, by a wide margin indeed')}</Story>`,
    },
  ])
}

const ANSWERS: IdmlAnswers = { chapterTitles: { paragraphStyle: 'Heading' }, openers: { pages: ['1'] } }

async function imported(bytes: Uint8Array, answers: IdmlAnswers = ANSWERS, asset?: IdmlAssetMap, origins?: IdmlImportOptions['origins']) {
  const options = { answers: { parts: { none: true as const }, ...answers }, ...(asset ? { asset } : {}), ...(origins ? { origins } : {}) }
  const result = await importIdml(bytes, options)
  const [chapter] = bookFromDocument(result.document).body
  if (!(chapter && 'html' in chapter)) throw new Error('no flowing chapter')
  const opener = 'opener' in chapter ? chapter.opener : undefined
  const svg = decodeURIComponent(opener?.artwork?.src ?? '')
  return { ...result, chapter, html: chapter.html ?? '', opener, svg }
}

const count = (text: string, part: string) => text.split(part).length - 1

describe('chapter opener art', () => {
  test('asks which pages open a chapter with art, without requiring it, and refuses a page that does not', async () => {
    const bytes = await fixture(polygon(10))
    const { questions } = await inspectIdml(bytes)
    const question = questions.find((open) => open.id === 'openers')
    expect(question?.optional).toBe(true)
    expect(question?.candidates.map((candidate) => candidate.answer)).toEqual([{ pages: ['1'] }])
    const refused = await inspectIdml(bytes, { openers: { pages: ['2'] } }).then(() => '', String)
    expect(refused).toContain('where no chapter opens with art')
  })

  test('joins the art groups into one image over a real heading, printed once', async () => {
    const result = await imported(await fixture(polygon(10) + polygon(50)))

    expect(result.opener?.height).toBe('20pt')
    expect(result.opener?.artwork?.src).toStartWith('data:image/svg+xml,')
    expect(result.svg).toContain('viewBox="0 0 60 20"')
    expect(count(result.svg, '<path ')).toBe(2)
    expect(result.svg).not.toContain('currentColor')
    expect(result.chapter.title).toBe('The title')
    expect(result.html).not.toContain('The title')
    expect(result.html).not.toContain('idml-title-block')
    expect(result.html).not.toContain('data-idml')
    expect(result.html.indexOf('Under the title')).toBeLessThan(result.html.indexOf('a much longer body'))
    const built = bookDocument(bookFromDocument(result.document)).html
    expect(count(built, '>The title<')).toBe(1)
    expect(built).toContain('src="data:image/svg+xml,')
  })

  test('takes the src of a lone linked image', async () => {
    const result = await imported(await fixture(link), ANSWERS, () => '<img src="data:image/png;base64,AA==" alt="">')

    expect(result.opener).toEqual({ artwork: { src: 'data:image/png;base64,AA==' }, height: '20pt' })
  })

  test('reports an image address the sanitizer strips as a missing asset', async () => {
    const result = await imported(await fixture(link), ANSWERS, () => '<img src="https://host.example/a.png" alt="">')

    expect(result.opener).toBeUndefined()
    expect(result.report.unsupportedElements['opener:missing asset']).toBe(1)
  })

  test('keeps an image under an approved origin, as an opener and in a title block', async () => {
    const asset = () => '<img src="https://host.example/a.png" alt="">'
    const origins = [{ origin: 'https://host.example', kinds: ['image' as const] }]
    const opened = await imported(await fixture(link), ANSWERS, asset, origins)
    const blocked = await imported(await fixture(link), {}, asset, origins.values())

    expect(opened.opener?.artwork).toEqual({ src: 'https://host.example/a.png' })
    expect(blocked.html).toContain('<img src="https://host.example/a.png" alt>')
    expect(opened.report.strippedAssetContent).toEqual({})
  })

  test('names a dropped image address under the linked URI', async () => {
    const origins = [{ origin: 'https://host.example', kinds: ['image' as const] }]
    for (const address of ['https://other.example/a.png', 'art/a.png', 'app://art/a.png']) {
      const result = await imported(await fixture(link), ANSWERS, () => `<img src="${address}">`, origins)

      expect(result.report.strippedAssetContent['file:art.png']).toContain(`dropped image address ${address}`)
    }
  })

  test('names every dropped address of one linked URI', async () => {
    const addresses = Array.from({ length: 7 }, (_, index) => `art/${String(index)}.png`)
    const asset = () => `<div>${addresses.map((address) => `<img src="${address}">`).join('')}</div>`
    const result = await imported(await fixture(link), ANSWERS, asset)

    const named = result.report.strippedAssetContent['file:art.png']
    for (const address of addresses) expect(named).toContain(`dropped image address ${address}`)
  })

  test('reports an address that cannot share an image with other art under its own cause', async () => {
    const result = await imported(await fixture(polygon(10) + link), ANSWERS, () => '<img src="https://images.unsplash.com/a.png" alt="">')

    expect(result.opener).toBeUndefined()
    expect(result.report.unsupportedElements['opener:address not data']).toBe(1)
  })

  test('holds a linked SVG, its colour resolved, beside the drawn art', async () => {
    const asset = () => '<svg viewBox="0 0 4 2"><path d="M0 0" fill="currentColor"/></svg>'
    const result = await imported(await fixture(polygon(10) + link), ANSWERS, asset)

    expect(result.opener?.height).toBe('40pt')
    expect(result.svg).toContain('<image x="10" y="20" width="40" height="20" href="data:image/svg+xml,')
    expect(decodeURIComponent(result.svg)).toContain('viewBox="0 0 4 2"')
    expect(decodeURIComponent(result.svg)).toContain('color="#000000"')
  })

  test('keeps the title block and reports where an asset is missing', async () => {
    const result = await imported(await fixture(polygon(10) + link))

    expect(result.opener).toBeUndefined()
    expect(result.html).toStartWith('<div class="idml-title-block"')
    expect(result.html).toContain('<svg')
    expect(count(result.html, 'The title')).toBe(1)
    expect(result.html).not.toContain('data-idml')
    expect(result.report.unsupportedElements['opener:missing asset']).toBe(1)
  })

  test('keeps the title block and reports where no title is found', async () => {
    const result = await imported(await fixture(polygon(10), paragraph('Heading', ' ') + paragraph('Body', 'No heading')))

    expect(result.opener).toBeUndefined()
    expect(result.html).toContain('idml-title-block')
    expect(result.report.unsupportedElements['opener:untitled']).toBe(1)
  })

  test('leaves a part opener its heading and reports it', async () => {
    const answers: IdmlAnswers = { ...ANSWERS, parts: { pages: ['1'] }, titles: { firstParagraph: true } }
    const result = await importIdml(await fixture(polygon(10)), { answers })
    const [part] = bookFromDocument(result.document).body

    expect(JSON.stringify(part)).toContain('The title')
    expect(result.report.unsupportedElements['opener:part opener']).toBe(1)
  })

  test('leaves hidden-layer art out and counts it, whether or not the page opens', async () => {
    const layer = '<Layer Self="h" Name="Draft" Visible="false"/>'
    const art = polygon(10) + polygon(50).replace('<Polygon ', '<Polygon ItemLayer="h" ')
    const header = paragraph('Heading', 'The title')
    const opened = await imported(await fixture(art, header, layer))
    const untitled = await imported(await fixture(art, paragraph('Heading', ' '), layer))

    expect(count(opened.svg, '<path ')).toBe(1)
    expect(untitled.opener).toBeUndefined()
    for (const result of [opened, untitled]) expect(result.report.unsupportedElements['opener:art on a hidden layer']).toBe(1)
  })

  test('leaves the title block where the question is unanswered', async () => {
    const bytes = await fixture(polygon(10))
    const result = await imported(bytes, { chapterTitles: { paragraphStyle: 'Heading' } })

    expect(result.opener).toBeUndefined()
    expect(result.html).toContain('idml-title-block')
    expect(count(result.html, 'The title')).toBe(1)
    expect(result.html).not.toContain('data-idml')
  })
})

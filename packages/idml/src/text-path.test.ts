import { describe, expect, test } from 'bun:test'
import { bookFromDocument } from '@segnavia/format'
import { sanitize } from '@segnavia/html'
import { importIdml } from './import.ts'
import { bracketRange } from './text-path-geometry.ts'
import type { IdmlAnswers } from './types.ts'
import { testZip } from './zip.test-helper.ts'

// A circle of radius 30 round (50, 50), from its lowest point, as InDesign writes an oval.
const CIRCLE = (
  [
    ['50 80', '33 80', '67 80'],
    ['80 50', '80 67', '80 33'],
    ['50 20', '67 20', '33 20'],
    ['20 50', '20 33', '20 67'],
  ] as const
)
  .map(([anchor, left, right]) => `<PathPointType Anchor="${anchor}" LeftDirection="${left}" RightDirection="${right}"/>`)
  .join('')
const geometry = `<GeometryPathType PathOpen="false"><PathPointArray>${CIRCLE}</PathPointArray></GeometryPathType>`
const outline = `<Properties><PathGeometry>${geometry}</PathGeometry></Properties>`

const at = (page: number) => `ItemTransform="1 0 0 1 ${String(page * 100)} 0"`

const SETTINGS = [
  'PathAlignment="CenterPathAlignment" TextAlignment="BaselineTextAlignment"',
  'FlipPathEffect="NotFlipped" PathSpacing="0" StartBracket="20" EndBracket="21"',
].join(' ')

function oval(page: number, story: string, item = at(page)): string {
  const path = `<TextPath Self="tp-${story}" ParentStory="${story}" ${SETTINGS}/>`
  return `<Oval Self="o-${story}" StrokeWeight="0" StrokeColor="Swatch/None" ${item}>${outline}${path}</Oval>`
}

const corners = '<PathPointType Anchor="10 10"/><PathPointType Anchor="90 90"/>'
const frame = (page: number, story: string) =>
  `<TextFrame ParentStory="${story}" ${at(page)}><PathGeometry>${corners}</PathGeometry></TextFrame>`

function story(id: string, attributes = '', content = `${id} text`): string {
  const run = `<CharacterStyleRange PointSize="9"><Content>${content}</Content></CharacterStyleRange>`
  return `<Story Self="${id}"><ParagraphStyleRange ${attributes}>${run}</ParagraphStyleRange></Story>`
}

interface Fixture {
  items: string
  stories: Record<string, string>
  pages?: number
  master?: string
  styles?: string
  answers?: IdmlAnswers
  declared?: string
}

const MAP = [
  '<DocumentPreference PageWidth="100" PageHeight="100" FacingPages="true" PageBinding="LeftToRight"/>',
  '<MarginPreference Top="10" Bottom="10" Left="10" Right="10"/>',
  '<idPkg:Spread src="Spreads/s.xml"/><idPkg:MasterSpread src="MasterSpreads/m.xml"/>',
].join('')

async function imported({ items, stories, pages = 1, master = '', styles = '', answers = {}, declared = '' }: Fixture) {
  const spread = Array.from({ length: pages }, (_, page) => `<Page Self="p${String(page)}" GeometricBounds="0 0 100 100" ${at(page)}/>`)
  const bytes = await testZip([
    { name: 'mimetype', content: 'application/vnd.adobe.indesign-idml-package' },
    { name: 'designmap.xml', content: `<Document Self="paths">${MAP}${declared}</Document>` },
    { name: 'Spreads/s.xml', content: `<Spread Self="s">${spread.join('')}${items}</Spread>` },
    {
      name: 'MasterSpreads/m.xml',
      content: `<MasterSpread Self="m"><Page Self="mp" GeometricBounds="0 0 100 100"/>${master}</MasterSpread>`,
    },
    { name: 'Resources/Styles.xml', content: `<idPkg:Styles><RootParagraphStyleGroup>${styles}</RootParagraphStyleGroup></idPkg:Styles>` },
    ...Object.entries(stories).map(([id, content]) => ({ name: `Stories/${id}.xml`, content })),
  ])
  const result = await importIdml(bytes, { answers: { parts: { none: true }, ...answers } })
  const html = JSON.stringify(bookFromDocument(result.document).body).replaceAll('\\"', '"')
  const flowing = bookFromDocument(result.document).body.filter((entry) => !('kind' in entry && entry.kind === 'designed'))
  const { unsupportedElements: report, unsupportedStyleProperties: properties } = result.report
  return { html, flowing: flowing.length, report, properties }
}

const reported = (report: Record<string, number>) => Object.keys(report).filter((key) => key.startsWith('TextPath'))

describe('type on a path', () => {
  test('sets the story on the oval of its page, from the start bracket round a whole turn', async () => {
    const { html, flowing, report } = await imported({ items: oval(0, 'ring'), stories: { ring: story('ring') } })

    expect(flowing).toBe(0)
    expect(html).toContain('<textPath href="#idml-text-path-tp-ring" startOffset="26.67">')
    expect(html).toContain('<text direction="ltr" text-anchor="start" dominant-baseline="alphabetic"')
    // Two turns of the four-segment outline, so text past the first anchor runs on.
    expect(/ d="(M[^"]+)"/.exec(html)?.[1]?.split('C').slice(1)).toHaveLength(8)
    expect(sanitize(html)).toContain('href="#idml-text-path-tp-ring"')
    expect(reported(report)).toEqual([])
    expect(Object.keys(report)).not.toContain('Oval')
  })

  test('reads Hebrew right to left, from the end of the bracket range', async () => {
    const hebrew = story('ring', 'ParagraphDirection="RightToLeftDirection" Justification="RightAlign"', 'שלום')
    const { html } = await imported({
      items: oval(0, 'ring').replace('BaselineTextAlignment', 'CenterTextAlignment'),
      stories: { ring: hebrew },
    })

    // A circle of radius 30 is 188.5 round: the range is one turn from 20, and RTL text starts at its end.
    expect(html).toMatch(/<text direction="rtl" text-anchor="start" dominant-baseline="central"/)
    expect(Number(/startOffset="([\d.]+)"/.exec(html)?.[1])).toBeCloseTo((20 + 188.5) * (4 / 3), -1)
  })

  test('leads a chapter from its opening page with the path text', async () => {
    const { html, flowing } = await imported({
      items: frame(0, 'body') + oval(0, 'ring'),
      stories: { body: story('body', '', 'A much longer body story'), ring: story('ring') },
    })

    expect(flowing).toBe(1)
    expect(html).toContain('idml-title-block')
    expect(html).toContain('<textPath')
    expect(html).toContain('ring text')
    expect(html.indexOf('ring text')).toBeLessThan(html.indexOf('A much longer body story'))
  })

  test('keeps the path text ahead of a chapter whose opening page art becomes its opener', async () => {
    const heading = 'AppliedParagraphStyle="ParagraphStyle/Heading"'
    const art = `<Polygon FillColor="Swatch/Black">${outline}</Polygon>`
    const { html } = await imported({
      items: frame(0, 'body') + art + oval(0, 'ring'),
      stories: { body: story('body', heading, 'The title<Br/>A much longer body story'), ring: story('ring') },
      styles: '<ParagraphStyle Self="ParagraphStyle/Heading" Name="Heading"/>',
      answers: { chapterTitles: { paragraphStyle: 'Heading' }, openers: { pages: ['p0'] } },
    })

    expect(html).toContain('"opener":{')
    expect(html).toContain('<textPath')
    expect(html.indexOf('ring text')).toBeLessThan(html.indexOf('A much longer body story'))
  })

  test('draws a flipped path the other way, with the range measured from the other end', async () => {
    const items = oval(0, 'ring').replace('"NotFlipped"', '"Flipped"')
    const { html, flowing, report } = await imported({ items, stories: { ring: story('ring') } })

    expect(flowing).toBe(0)
    expect(reported(report)).toEqual([])
    // The outline starts at the same anchor and leaves it for the other neighbour.
    expect(html).toContain('d="M56 96C33.33 96 16 78.67 16 56')
    // A whole turn from 20, seen from the far side, starts 20 short of the turn's end.
    expect(Number(/startOffset="([\d.]+)"/.exec(html)?.[1])).toBeCloseTo((188.5 - 20) * (4 / 3), -1)
  })

  test('draws a path without its spacing and reports it as a property', async () => {
    const items = oval(0, 'ring').replace('PathSpacing="0"', 'PathSpacing="3"')
    const { html, report, properties } = await imported({ items, stories: { ring: story('ring') } })

    expect(html).toContain('<textPath')
    expect(reported(report)).toEqual([])
    expect(properties['PathSpacing:3']).toBe(1)
  })

  test.each([
    ['PathEffect="SkewPathEffect"', 'TextPath:PathEffect:SkewPathEffect'],
    ['TextAlignment="Unknown"', 'TextPath:TextAlignment:Unknown'],
  ])('keeps the text flowing where %s cannot be drawn', async (setting, name) => {
    const items = oval(0, 'ring').replace('TextAlignment="BaselineTextAlignment"', '').replace('StartBracket', `${setting} StartBracket`)
    const { html, flowing, report } = await imported({ items, stories: { ring: story('ring') } })

    expect(flowing).toBe(1)
    expect(html).toContain('ring text')
    expect(html).not.toContain('<textPath')
    expect(reported(report)).toEqual([name])
  })

  test('refuses a mirrored item and a second paragraph by name', async () => {
    const two = story('two').replace('</Content>', '</Content><Br/><Content>more</Content>')
    const items = oval(0, 'ring', 'ItemTransform="-1 0 0 1 100 0"') + oval(1, 'two')
    const { flowing, report } = await imported({ items, stories: { ring: story('ring'), two }, pages: 2 })

    expect(flowing).toBe(2)
    expect(reported(report).sort()).toEqual(['TextPath:mirrored item', 'TextPath:multiple paragraphs'])
  })

  test('keeps the text flowing for a path on a page inside a chapter', async () => {
    const items = frame(0, 'body') + oval(1, 'ring') + frame(2, 'body')
    const stories = { body: story('body'), ring: story('ring') }
    const { flowing, report } = await imported({ items, stories, pages: 3 })

    expect(flowing).toBe(2)
    expect(reported(report)).toEqual(['TextPath:page of flowing text'])
  })

  test('keeps a path flowing on a page inside another story that a refused path leaves threaded', async () => {
    const items = frame(0, 'body') + oval(1, 'body') + oval(1, 'ring') + frame(2, 'body')
    const { flowing, report } = await imported({ items, stories: { body: story('body'), ring: story('ring') }, pages: 3 })

    expect(flowing).toBe(2)
    expect(reported(report).sort()).toEqual(['TextPath:page of flowing text', 'TextPath:threaded'])
  })

  test('flows the story of a path whose hidden layer leaves its page out, and draws it where the page is kept', async () => {
    const declared = '<Layer Self="h" Name="Draft" Visible="false"/>'
    const hidden = (page: number) => oval(page, 'ring', `ItemLayer="h" ${at(page)}`)
    const stories = { body: story('body'), ring: story('ring') }
    const after = await imported({ items: frame(0, 'body') + hidden(1), stories, pages: 2, declared })

    expect(after.flowing).toBe(2)
    expect(after.html).toContain('ring text')
    expect(after.html).not.toContain('<textPath')
    expect(reported(after.report)).toEqual(['TextPath:hidden layer'])

    // Ahead of the body the page is kept, so the path keeps its place under the layer's condition.
    const before = await imported({ items: hidden(0) + frame(1, 'body'), stories, pages: 2, declared })

    expect(before.html).toContain('<textPath')
    expect(before.html).toContain('data-segnavia-condition="layer:Draft"')
    expect(reported(before.report)).toEqual([])
  })

  test('leaves out the text of a switched-off path, unless a shown frame holds it too', async () => {
    const off = (page: number, story: string) => oval(page, story, `Visible="false" ${at(page)}`)
    const stories = { body: story('body'), ring: story('ring') }
    const alone = await imported({ items: frame(0, 'body') + off(1, 'ring'), stories, pages: 2 })

    expect(alone.html).not.toContain('ring text')
    expect(reported(alone.report)).toEqual(['TextPath:hidden'])

    const held = await imported({ items: frame(0, 'body') + off(1, 'body'), stories: { body: story('body') }, pages: 2 })

    expect(held.html).toContain('body text')
    expect(held.html).not.toContain('<textPath')

    const items = frame(0, 'body') + oval(1, 'ring') + off(2, 'ring')
    const both = await imported({ items, stories, pages: 3 })

    expect(both.html).toContain('<textPath')
    expect(both.html).toContain('ring text')
    expect(reported(both.report)).toEqual(['TextPath:hidden'])
  })

  test('never flows a master page path as a chapter', async () => {
    const master = oval(0, 'running')
    const { flowing, report } = await imported({
      items: frame(0, 'body'),
      master,
      stories: { body: story('body'), running: story('running') },
    })

    expect(flowing).toBe(1)
    expect(reported(report)).toEqual(['TextPath:master page'])
  })
})

describe('bracket range', () => {
  test('runs forward round a closed path, and a whole turn where the brackets meet', () => {
    expect(bracketRange(100, false, { start: 70, end: 20 })).toEqual({ start: 70, end: 120 })
    expect(bracketRange(100, false, { start: 70, end: 71 })).toEqual({ start: 70, end: 170 })
  })

  test('leaves an open path no range where the end is not past the start', () => {
    expect(bracketRange(100, true, { start: 70, end: 20 })).toBeUndefined()
    expect(bracketRange(100, true, { start: 10, end: 300 })).toEqual({ start: 10, end: 100 })
  })
})

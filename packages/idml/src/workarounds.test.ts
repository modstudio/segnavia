import { expect, test } from 'bun:test'
import { Document } from '@segnavia/format'
import { planEmptyParagraphs } from './empty-paragraphs.ts'
import { importIdml } from './import.ts'
import { testZip } from './zip.test-helper.ts'

const frame = (id: string, story: string, [top, left, bottom, right]: [number, number, number, number], preference = '') => {
  const corners = [
    [left, top],
    [right, bottom],
  ]
  const anchors = corners.map((corner) => `<PathPointType Anchor="${corner.join(' ')}"/>`).join('')
  return `<TextFrame Self="${id}" ParentStory="${story}">${preference}<PathGeometry>${anchors}</PathGeometry></TextFrame>`
}

const run = (content: string, attributes = '') => {
  const applied = 'AppliedCharacterStyle="CharacterStyle/$ID/[No character style]"'
  return `<CharacterStyleRange ${applied}${attributes}>${content}</CharacterStyleRange>`
}

const range = (content: string, style = 'Body') =>
  `<ParagraphStyleRange AppliedParagraphStyle="ParagraphStyle/${style}">${content}</ParagraphStyleRange>`

/** One paragraph per entry, each closed by a break except the last. */
const paragraphs = (...texts: string[]) => {
  const content = texts.map((text) => (text ? `<Content>${text}</Content>` : ''))
  return range(run(content.join('<Br/>')))
}

const STYLES = `<idPkg:Styles xmlns:idPkg="x">
  <RootParagraphStyleGroup>
    <ParagraphStyle Self="ParagraphStyle/Body" Name="Body" PointSize="10" SpaceBefore="2">
      <Properties><Leading type="unit">14</Leading></Properties>
    </ParagraphStyle>
    <ParagraphStyle Self="ParagraphStyle/Trailed" Name="Trailed" BasedOn="ParagraphStyle/Body" SpaceAfter="6"/>
    <ParagraphStyle Self="ParagraphStyle/Wide" Name="Wide" SpanColumnType="SpanColumns"
      ParagraphShadingOn="true" ParagraphShadingColor="Color/Gray"/>
  </RootParagraphStyleGroup>
</idPkg:Styles>`

interface Fixture {
  story: string
  framePreference?: string
  master?: { story: string }[]
  overrides?: string
}

function designMap(master: unknown[]): string {
  const stories = ['s1', ...master.map((_, at) => `m${String(at)}`)].map((id) => `<Story src="Stories/Story_${id}.xml"/>`).join('')
  const variable = `<TextVariable Self="tv" Name="Siman" VariableType="MatchCharacterStyleType">
    <MatchCharacterStylePreference AppliedCharacterStyle="CharacterStyle/Siman" SearchStrategy="FirstOnPage"/></TextVariable>`
  const spreads = '<Spread src="Spreads/Spread_s.xml"/><MasterSpread src="MasterSpreads/MasterSpread_a.xml"/>'
  return `<Document Self="d" PageBinding="RightToLeft">${stories}${spreads}${variable}</Document>`
}

const PREFERENCES = `<Preferences>
  <DocumentPreference PageWidth="600" PageHeight="800" FacingPages="false" PageBinding="RightToLeft"/>
  <MarginPreference Top="80" Bottom="80" Left="40" Right="40"/></Preferences>`

const SWATCHES = '<Graphic><Color Self="Color/Gray" Name="Gray" Model="Process" Space="CMYK" ColorValue="0 0 0 20"/></Graphic>'

function masterSpread(master: unknown[]): string {
  const frames = master.map((_, at) => frame(`mf${String(at)}`, `m${String(at)}`, [20 + at * 30, 40, 40 + at * 30, 560])).join('')
  const margins = '<MarginPreference Top="80" Bottom="80" Left="40" Right="40"/>'
  const page = `<Page Self="ap" GeometricBounds="0 0 800 600">${margins}</Page>`
  return `<MasterSpread Self="a" BaseName="A">${page}${frames}</MasterSpread>`
}

async function importStory({ story, master = [], overrides = '', framePreference = '' }: Fixture) {
  const page = `<Page Self="p1" Name="1" AppliedMaster="a" GeometricBounds="0 0 800 600"${overrides}/>`
  const body = frame('f1', 's1', [100, 100, 700, 500], framePreference)
  const masterStories = master.map((item, at) => {
    const id = `m${String(at)}`
    return { name: `Stories/Story_${id}.xml`, content: `<Story Self="${id}">${range(run(item.story))}</Story>` }
  })
  return importIdml(
    await testZip([
      { name: 'mimetype', content: 'application/vnd.adobe.indesign-idml-package' },
      { name: 'designmap.xml', content: designMap(master) },
      { name: 'Resources/Preferences.xml', content: PREFERENCES },
      { name: 'Resources/Styles.xml', content: STYLES },
      { name: 'Resources/Graphic.xml', content: SWATCHES },
      { name: 'Spreads/Spread_s.xml', content: `<Spread Self="s">${page}${body}</Spread>` },
      { name: 'MasterSpreads/MasterSpread_a.xml', content: masterSpread(master) },
      { name: 'Stories/Story_s1.xml', content: `<Story Self="s1">${story}</Story>` },
      ...masterStories,
    ]),
    { newId: ids() },
  )
}

function ids() {
  let next = 0
  return () => `00000000-0000-7000-8000-${String(++next).padStart(12, '0')}`
}

async function imported(fixture: Fixture) {
  const { document, report } = await importStory(fixture)
  Document.parse(document)
  const body = document.children[0]
  const section = body?.type === 'division' ? body.children[0] : undefined
  const flow = section?.type === 'section' ? section.children[0] : undefined
  const html = flow?.type === 'flow' ? flow.html : ''
  const textStyles = document.style?.textStyles ?? {}
  return { html: html.replace(/ (?:data-segnavia-)?id="[^"]*"/g, ''), css: document.style?.css ?? '', textStyles, report }
}

const found = (report: Awaited<ReturnType<typeof importStory>>['report']) =>
  report.workarounds.map(({ pattern, became, locations }) => `${pattern}:${became}:${String(locations.length)}`)

/** The declarations of the override class on the paragraph holding `text`. */
function override(html: string, css: string, text: string): string {
  const name = new RegExp(`class="[^"]*(idml-o-\\d+)"[^>]*>${text}<`).exec(html)?.[1]
  return new RegExp(`\\.${String(name)}\\{([^}]*)\\}`).exec(css)?.[1] ?? ''
}

test('empty paragraphs become space before the next block', async () => {
  const { html, css, report } = await imported({ story: paragraphs('One', '', '', 'Two') })

  expect(html.match(/<p\b/g)).toHaveLength(2)
  // Its own 2 points, then two empty paragraphs of 2 before and 14 of leading.
  expect(override(html, css, 'Two')).toContain('margin-block-start:34pt')
  // The paragraph above states no space after, so no browser margin may stand in for it.
  expect(override(html, css, 'One')).toContain('margin-block-end:0pt')
  expect(found(report)).toEqual(['emptyParagraph:spaceBefore:2'])
})

test('the moved space includes the space after above it, which margins would collapse', async () => {
  const story = `${range(run('<Content>One</Content><Br/>'), 'Trailed')}${range(run('<Br/><Content>Two</Content>'))}`
  const { html, css } = await imported({ story })

  // 6 after the first, 16 for the empty paragraph and 2 before the second.
  expect(override(html, css, 'Two')).toContain('margin-block-start:24pt')
  // A stated space after is left as the file has it.
  expect(override(html, css, 'One')).not.toContain('margin-block-end')
})

test('an empty paragraph that does more than take space is kept and reported', async () => {
  const broken = range(run('<Content>One</Content><Br/>') + run('<Br/>', ' ParagraphBreakType="NextPage"') + run('<Content>Two</Content>'))
  const { html, report } = await imported({ story: broken })

  expect(html.match(/<p\b/g)).toHaveLength(3)
  expect(found(report)).toEqual(['emptyParagraph:unmodeled:1'])
})

test.each([
  ['starts a column', ' StartParagraph="NextColumn"'],
  ['draws a rule', ' RuleAbove="true"'],
  ['is shaded', ' ParagraphShadingOn="True"'],
])('an empty paragraph that %s stays and is reported', async (_, setting) => {
  const gap = `<ParagraphStyleRange AppliedParagraphStyle="ParagraphStyle/Body"${setting}>${run('<Br/>')}</ParagraphStyleRange>`
  const { html, report } = await imported({
    story: `${range(run('<Content>One</Content><Br/>'))}${gap}${range(run('<Content>Two</Content>'))}`,
  })

  expect(html.match(/<p\b/g)).toHaveLength(3)
  expect(found(report)).toEqual(['emptyParagraph:unmodeled:1'])
})

test('an empty paragraph before one that stays is kept with it', async () => {
  const plain = range(run('<Content>One</Content><Br/><Br/>'))
  const ruled = `<ParagraphStyleRange AppliedParagraphStyle="ParagraphStyle/Body" RuleAbove="true">${run('<Br/>')}</ParagraphStyleRange>`
  const { html, report } = await imported({ story: `${plain}${ruled}${range(run('<Content>Two</Content>'))}` })

  expect(html.match(/<p\b/g)).toHaveLength(4)
  expect(found(report)).toEqual(['emptyParagraph:unmodeled:2'])
})

test('moved spacing wins over spacing the range states in its properties', async () => {
  const stated = (name: string, content: string) => {
    const properties = `<Properties><${name} type="unit">4</${name}></Properties>`
    return `<ParagraphStyleRange AppliedParagraphStyle="ParagraphStyle/Body">${properties}${run(content)}</ParagraphStyleRange>`
  }
  const story = `${stated('SpaceAfter', '<Content>One</Content><Br/>')}${stated('SpaceBefore', '<Br/><Content>Two</Content>')}`
  const { html, css } = await imported({ story })

  // 4 after the first, the empty paragraph's 4 before and 14 of leading, and the second's own 4.
  expect(override(html, css, 'Two')).toContain('margin-block-start:26pt')
})

test('an empty paragraph with nothing after it, or beside a table, stays', async () => {
  const table =
    '<Table Self="t" ColumnCount="1" BodyRowCount="1"><Row Name="0"/><Column Name="0" SingleColumnWidth="50"/><Cell Name="0:0"/></Table>'
  const { report } = await imported({ story: range(run(`<Content>One</Content><Br/><Br/>${table}<Br/><Content>Two</Content><Br/><Br/>`)) })

  expect(found(report)).toEqual(['emptyParagraph:unmodeled:2'])
})

test('an empty paragraph with a table directly above stays', () => {
  const gap = { kind: 'empty', height: 16, fixed: false } as const
  const plan = planEmptyParagraphs([{ kind: 'table' }, gap, { kind: 'content' }])

  expect(plan.kept).toEqual([1])
})

test('typed numbers in sequence become one ordered list, across an empty paragraph', async () => {
  const { html, css, report } = await imported({ story: paragraphs('1 first', '2\tsecond', '', '3 third') })

  expect(html).toMatch(/^<ol class="idml-list idml-list-decimal"><li [^>]*>first<\/li><li [^>]*>second<\/li><li [^>]*>third<\/li><\/ol>$/)
  expect(html.match(/<li class="segnavia-style-body[^"]*" dir="ltr"/g)).toHaveLength(3)
  expect(css).toContain('.idml-list-decimal>li::marker{content:counter(list-item) " "}')
  expect(found(report)).toEqual(['emptyParagraph:spaceBefore:1', 'typedNumber:orderedList:3'])
})

test('a broken sequence stays as text and is reported', async () => {
  const { html, css, report } = await imported({ story: paragraphs('1 first', '3 third') })

  expect(html).not.toContain('<ol')
  expect(html).toContain('>1 first</p>')
  expect(html).toContain('>3 third</p>')
  expect(css).not.toContain('idml-list')
  expect(found(report)).toEqual(['typedNumber:unmodeled:2'])
})

test('Hebrew letters in sequence become a list with a Hebrew counter', async () => {
  const { html, report } = await imported({ story: paragraphs('א ראשון', 'ב שני', 'ג שלישי') })

  expect(html).toMatch(/^<ol class="idml-list idml-list-hebrew"><li [^>]*>ראשון<\/li><li [^>]*>שני<\/li><li [^>]*>שלישי<\/li><\/ol>$/)
  expect(found(report)).toEqual(['typedNumber:orderedList:3'])
})

test.each([
  ['speakerLabel', paragraphs('Leader:\tpraise', 'All:\tfor ever', 'Leader\tagain'), 3],
  ['refrain', paragraphs('He made the heavens\tfor ever', 'He spread the earth \t for ever.'), 2],
  ['alignedPairs', range(run('<Content>all nights\tleavened\u2028this night\tunleavened</Content>')), 1],
  ['itemRow', paragraphs('\tblood\tfrogs\tlice'), 1],
])('a tab-built %s is reported and its text keeps its tabs', async (pattern, story, count) => {
  const { html, report } = await imported({ story })

  expect(found(report)).toEqual([`${pattern}:unmodeled:${String(count)}`])
  expect(report.workarounds[0]?.locations[0]).toContain('Stories/Story_s1.xml')
  expect(html).toContain('\t')
  expect(html).not.toContain('<ol')
})

test('a single ordinary tab is not a pattern', async () => {
  expect((await imported({ story: paragraphs('a long opening clause of a sentence\tand its end') })).report.workarounds).toEqual([])
})

test('column span and shading still reach the styled paragraph', async () => {
  const { html, textStyles } = await imported({
    story: `${range(run('<Content>Wide</Content><Br/>'), 'Wide')}${range(run('<Content>Narrow</Content>'))}`,
    framePreference: '<TextFramePreference TextColumnCount="2"/>',
  })

  expect(/<p class="segnavia-style-wide[^>]*>/.exec(html)?.[0]).not.toContain('data-columns')
  expect(/<p class="segnavia-style-body[^>]*>/.exec(html)?.[0]).toContain('data-columns="2"')
  expect(textStyles['wide']?.shading).toBe('#cccccc')
})

test('folio and running-head frames and a master override are reported', async () => {
  const { report } = await imported({
    story: paragraphs('Body'),
    master: [{ story: '<Content><?ACE 18?></Content>' }, { story: '<TextVariableInstance AssociatedTextVariable="tv"/>' }],
    overrides: ' OverrideList="mf0"',
  })

  expect(report.workarounds).toEqual([
    { pattern: 'pageNumberFrame', became: 'folio', locations: ['A#mf0'] },
    { pattern: 'runningHeadFrame', became: 'headTemplate', locations: ['A#mf1'] },
  ])
  expect(report.unmappedFeatures).toEqual({ masterItemOverride: ['p1'] })
})

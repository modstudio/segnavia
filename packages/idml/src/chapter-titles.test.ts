import { expect, test } from 'bun:test'
import { bookFromDocument } from '@segnavia/format'
import { bookDocument } from '@segnavia/html'
import { importIdml, inspectIdml } from './import.ts'
import type { IdmlAnswers } from './types.ts'
import { testZip } from './zip.test-helper.ts'

const paragraph = (style: string, content: string) =>
  `<ParagraphStyleRange AppliedParagraphStyle="ParagraphStyle/${style}">` +
  `<CharacterStyleRange>${content}</CharacterStyleRange></ParagraphStyleRange>`
const frame = (story: string, from: string, to: string) =>
  `<TextFrame ParentStory="${story}"><PathGeometry><PathPointType Anchor="${from}"/>` +
  `<PathPointType Anchor="${to}"/></PathGeometry></TextFrame>`
const style = (name: string) => `<ParagraphStyle Self="ParagraphStyle/${name}" Name="${name}"/>`
const page = (name: string, x: string) =>
  `<Page Self="p${name}" Name="${name}" GeometricBounds="0 0 100 100" ItemTransform="1 0 0 1 ${x} 0"/>`

const designmap =
  '<Document Self="d"><DocumentPreference PageWidth="100" PageHeight="100" FacingPages="false"/>' +
  '<MarginPreference Top="5" Bottom="5" Left="5" Right="5"/><idPkg:Spread src="Spreads/s.xml"/></Document>'
const stories = {
  low: paragraph('Heading', '<Content>Lower header</Content>'),
  head: paragraph('Heading', '<Content> </Content><Br/><Content>From the\u2028header</Content><Br/><Content>not this</Content>'),
  u1a: paragraph('Body', '<Content>a much longer body story than its header, by a wide margin indeed</Content>'),
  u2b: `${paragraph('Body', '<Content>opening words</Content><Br/>')}${paragraph('Heading', '<Content>From the flow</Content>')}`,
  u3c: paragraph('Body', '<Content>no heading here</Content>'),
}

// Page one holds a flow under two header stories that its title block claims, the upper one framed last;
// pages two and three hold a flow alone, the third with no paragraph in the heading style.
async function fixture(): Promise<Uint8Array> {
  const frames = [
    frame('u1a', '10 20', '90 90'),
    frame('low', '10 14', '90 19'),
    frame('head', '10 5', '90 13'),
    frame('u2b', '110 20', '190 90'),
    frame('u3c', '210 20', '290 90'),
  ]
  return testZip([
    { name: 'mimetype', content: 'application/vnd.adobe.indesign-idml-package' },
    { name: 'designmap.xml', content: designmap },
    {
      name: 'Resources/Styles.xml',
      content: `<idPkg:Styles><RootParagraphStyleGroup>${style('Heading')}${style('Body')}</RootParagraphStyleGroup></idPkg:Styles>`,
    },
    {
      name: 'Spreads/s.xml',
      content: `<Spread Self="s">${page('1', '0')}${page('2', '100')}${page('3', '200')}${frames.join('')}</Spread>`,
    },
    ...Object.entries(stories).map(([id, content]) => ({ name: `Stories/${id}.xml`, content: `<Story Self="${id}">${content}</Story>` })),
  ])
}

async function imported(answers: IdmlAnswers = {}) {
  const { document } = await importIdml(await fixture(), { answers: { parts: { none: true }, ...answers } })
  return bookFromDocument(document)
}

test('titles each chapter from the first worded paragraph in the style, from its topmost claimed header or its flow', async () => {
  const book = await imported({ chapterTitles: { paragraphStyle: 'Heading' } })
  expect(book.body.map((chapter) => chapter.title)).toEqual(['From the header', 'From the flow', ''])
})

test('leaves chapters untitled and unlisted, never named for their stories, without an answer', async () => {
  const built = bookDocument(await imported())
  expect(built.headings).toEqual([])
  expect(built.sections.map((section) => section.title)).toEqual(['', '', ''])
})

test('asks for the chapter title style without requiring it, and refuses a style the file lacks', async () => {
  const bytes = await fixture()
  const { questions } = await inspectIdml(bytes)
  const question = questions.find((open) => open.id === 'chapterTitles')
  expect(question?.optional).toBe(true)
  expect(question?.candidates.map((candidate) => candidate.answer)).toContainEqual({ paragraphStyle: 'Heading' })
  const answered = await inspectIdml(bytes, { chapterTitles: { paragraphStyle: 'Heading' } })
  expect(answered.questions.map((open) => open.id)).not.toContain('chapterTitles')
  const refused = await inspectIdml(bytes, { chapterTitles: { paragraphStyle: 'Missing' } }).then(() => '', String)
  expect(refused).toContain('answer chapterTitles with a paragraph style the file holds')
})

import { expect, test } from 'bun:test'
import { bookFromDocument } from '@segnavia/format'
import { resolveEdition } from '@segnavia/html'
import { runDirection } from './directions.ts'
import { importIdml, inspectIdml } from './import.ts'
import type { IdmlAnswers } from './types.ts'
import { testZip } from './zip.test-helper.ts'

const run = (content: string, style = '$ID/[No character style]') =>
  `<CharacterStyleRange AppliedCharacterStyle="${style}">${content}</CharacterStyleRange>`
const paragraph = (style: string, runs: string) =>
  `<ParagraphStyleRange AppliedParagraphStyle="ParagraphStyle/${style}">${runs}</ParagraphStyleRange>`

const story = [
  paragraph('Rubric', run('<Content>stand</Content><Br/>')),
  paragraph('Rubric', run('<Content>sit</Content><Br/>')),
  paragraph('Rubric', run('<Br/>')),
  paragraph(
    'Body',
    run('<Content>words </Content>') + run('<Content>bow</Content>', 'CharacterStyle/Aside') + run('<Content> more</Content>'),
  ),
].join('')

async function fixture(): Promise<Uint8Array> {
  return testZip([
    { name: 'mimetype', content: 'application/vnd.adobe.indesign-idml-package' },
    {
      name: 'designmap.xml',
      content:
        '<Document Self="d"><DocumentPreference PageWidth="100" PageHeight="100" FacingPages="false"/>' +
        '<MarginPreference Top="5" Bottom="5" Left="5" Right="5"/><idPkg:Spread src="Spreads/s.xml"/></Document>',
    },
    {
      name: 'Resources/Styles.xml',
      content:
        '<idPkg:Styles><RootParagraphStyleGroup><ParagraphStyle Self="ParagraphStyle/Rubric" Name="Rubric"/>' +
        '<ParagraphStyle Self="ParagraphStyle/Body" Name="Body"/></RootParagraphStyleGroup>' +
        '<RootCharacterStyleGroup><CharacterStyle Self="CharacterStyle/Aside" Name="Aside"/></RootCharacterStyleGroup></idPkg:Styles>',
    },
    {
      name: 'Spreads/s.xml',
      content:
        '<Spread Self="s"><Page Self="p1" Name="1" GeometricBounds="0 0 100 100" ItemTransform="1 0 0 1 0 0"/>' +
        '<TextFrame ParentStory="u1"><PathGeometry><PathPointType Anchor="10 10"/><PathPointType Anchor="90 90"/>' +
        '</PathGeometry></TextFrame></Spread>',
    },
    { name: 'Stories/u1.xml', content: `<Story Self="u1">${story}</Story>` },
  ])
}

async function imported(answers: IdmlAnswers = {}) {
  const { document } = await importIdml(await fixture(), { answers, newId: ids() })
  return document
}

function ids(): () => string {
  let next = 0
  return () => `id-${String(next++)}`
}

const html = (document: Awaited<ReturnType<typeof imported>>): string => {
  const [chapter = {}]: object[] = bookFromDocument(document).body
  return String(Reflect.get(chapter, 'html'))
}

test('marks the paragraphs and runs of the named styles, but not an empty one, and leaves them in place', async () => {
  const document = await imported({ directions: { styles: ['Rubric', 'Aside'] } })
  expect(document.directionTypes).toEqual([
    { name: 'rubric', label: 'Rubric', style: 'rubric' },
    { name: 'aside', label: 'Aside', style: 'aside' },
  ])
  expect(document.directionLayout?.arrangement).toBe('flow')
  const marked = html(document).match(/<(p|span)[^>]*data-segnavia-type="[^"]*"[^>]*>[^<]*/g)
  expect(marked).toHaveLength(3)
  expect(marked?.map((element) => element.includes('dir="ltr"'))).toEqual([true, true, true])
  expect(marked?.[2]).toStartWith('<span')
  expect(html(resolveEdition(document))).not.toContain('data-segnavia-direction-set')
})

test('leaves the output unchanged where the question is unanswered', async () => {
  const plain = await imported()
  expect(plain.directionTypes).toBeUndefined()
  expect(plain.directionLayout).toBeUndefined()
  expect(html(plain)).not.toContain('data-segnavia-role')
})

test('asks which styles are directions without requiring it, and refuses a style no text uses', async () => {
  const bytes = await fixture()
  const question = (await inspectIdml(bytes)).questions.find((open) => open.id === 'directions')
  expect(question?.optional).toBe(true)
  expect(question?.candidates.map((candidate) => candidate.answer)).toEqual([
    { styles: ['Rubric'] },
    { styles: ['Body'] },
    { styles: ['Aside'] },
  ])
  const refused = await inspectIdml(bytes, { directions: { styles: ['Missing'] } }).then(() => '', String)
  expect(refused).toContain('answer directions with paragraph or character styles the file uses')
})

test("takes a run's declared direction over its text's, its text's over its paragraph's", () => {
  expect(runDirection({ CharacterDirection: 'LeftToRightDirection' }, 'שלום', 'rtl')).toBe('ltr')
  expect(runDirection({ CharacterDirection: 'DefaultDirection' }, 'שלום', 'ltr')).toBe('rtl')
  expect(runDirection({}, '12 -', 'rtl')).toBe('rtl')
})

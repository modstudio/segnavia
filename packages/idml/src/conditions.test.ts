import { expect, test } from 'bun:test'
import { bookFromDocument, type Document } from '@segnavia/format'
import { resolveEdition } from '@segnavia/html'
import { importIdml } from './import.ts'
import { testZip } from './zip.test-helper.ts'

const run = (text: string, conditions?: string) =>
  `<CharacterStyleRange${conditions ? ` AppliedConditions="${conditions}"` : ''}><Content>${text}</Content></CharacterStyleRange>`
// The break that closes a paragraph sits inside its last run, as the file writes it.
const story = (id: string, ...paragraphs: string[]) => {
  const ranges = paragraphs.map((runs) => runs.replace(/<\/CharacterStyleRange>$/, '<Br/></CharacterStyleRange>'))
  const content = ranges.map((runs) => `<ParagraphStyleRange>${runs}</ParagraphStyleRange>`).join('')
  return { name: `Stories/Story_${id}.xml`, content: `<Story Self="${id}">${content}</Story>` }
}
const frame = (id: string, parent: string, layer: string, { top = 100, height = 100, extra = '' } = {}) => {
  const anchors = [`100 ${String(top)}`, `500 ${String(top + height)}`].map((anchor) => `<PathPointType Anchor="${anchor}"/>`).join('')
  return `<TextFrame Self="${id}" ParentStory="${parent}" ItemLayer="${layer}" ${extra}><PathGeometry>${anchors}</PathGeometry></TextFrame>`
}
const layer = (id: string, name: string, visible: boolean, printable = true) =>
  `<Layer Self="${id}" Name="${name}" Visible="${String(visible)}" Printable="${String(printable)}"/>`
const condition = (name: string, visible: boolean) => `<Condition Self="Condition/${name}" Name="${name}" Visible="${String(visible)}"/>`

interface Fixture {
  design: string
  pages: string[]
  stories: ReturnType<typeof story>[]
  master?: string
}

async function imported({ design, pages, stories, master }: Fixture) {
  const spreads = pages.map((_, index) => `<Spread src="Spreads/Spread_${String(index + 1)}.xml"/>`).join('')
  const masters = master ? '<MasterSpread src="MasterSpreads/M.xml"/>' : ''
  return importIdml(
    await testZip([
      { name: 'mimetype', content: 'application/vnd.adobe.indesign-idml-package' },
      { name: 'designmap.xml', content: `<Document Self="d">${design}${masters}${spreads}</Document>` },
      {
        name: 'Resources/Preferences.xml',
        content: `<Preferences><DocumentPreference PageWidth="600" PageHeight="800" FacingPages="false"/>
          <MarginPreference Top="80" Bottom="80" Left="40" Right="40"/></Preferences>`,
      },
      ...(master
        ? [
            {
              name: 'MasterSpreads/M.xml',
              content: `<MasterSpread Self="m" Name="A"><Page Self="mp" GeometricBounds="0 0 800 600">
                <MarginPreference Top="80" Bottom="80" Left="40" Right="40"/></Page>${master}</MasterSpread>`,
            },
          ]
        : []),
      ...pages.map((frames, index) => {
        const id = String(index + 1)
        const page = `<Page Self="p${id}" Name="${id}" GeometricBounds="0 0 800 600"${master ? ' AppliedMaster="m"' : ''}/>`
        return { name: `Spreads/Spread_${id}.xml`, content: `<Spread Self="s${id}">${page}${frames}</Spread>` }
      }),
      ...stories,
    ]),
  )
}

const shown = (document: Document, edition?: string) => JSON.stringify(bookFromDocument(resolveEdition(document, edition)))

const pair = (id: string, visible: boolean) => `<ListItem type="list"><ListItem type="object">Condition/${id}</ListItem>
  <ListItem type="boolean">${String(visible)}</ListItem></ListItem>`

test('conditions, sets and conditional text become definitions, editions and markers', async () => {
  const set = `<ConditionSet Self="ConditionSet/s" Name="Answers"><Properties><SetConditions type="list">
    ${pair('Teacher notes', true)}${pair('Student', false)}</SetConditions></Properties></ConditionSet>`
  const { document, report } = await imported({
    design: `${condition('Teacher notes', false)}${condition('Student', true)}${set}`,
    pages: [frame('f', 'u', 'l')],
    stories: [
      story(
        'u',
        `${run('always ')}${run('teacher', 'Condition/Teacher notes')}${run('pupil', 'Condition/Student')}`,
        run('whole', 'Condition/Teacher notes'),
        run('stray', 'Condition/Missing'),
        run('either', 'Condition/Teacher notes Condition/Student'),
      ),
    ],
  })

  expect(document.conditions).toMatchObject([{ name: 'Teacher-notes', label: 'Teacher notes' }, { name: 'Student' }])
  expect(document.editions).toMatchObject([
    { name: 'as-exported', conditions: ['Student'] },
    { name: 'Answers', conditions: ['Teacher-notes'] },
  ])
  expect(document.defaultEdition).toBe('as-exported')
  const exported = shown(document)
  for (const kept of ['always', 'pupil', 'stray', 'either']) expect(exported).toContain(kept)
  expect(exported).not.toContain('teacher')
  expect(exported).not.toContain('whole')
  const answers = shown(document, 'Answers')
  expect(answers).toContain('teacher')
  expect(answers).toContain('whole')
  expect(answers).not.toContain('pupil')
  // A wholly conditional paragraph leaves no empty block behind.
  expect(exported.match(/<p/g)).toHaveLength(3)
  expect(Object.keys(report.unknownConditions)).toEqual(['Missing'])
  expect(report.unknownConditions['Missing']?.join()).toContain('Story_u')
  expect(report.unsupportedOverrideProperties).toEqual({})
  expect(Object.keys(report.unsupportedElements)).toEqual(['Preferences'])
})

test('hidden layers become conditions on whole chapters, title-block items and master furniture', async () => {
  const { document, report } = await imported({
    design: `${layer('l', 'Layer 1', true, false)}${layer('h', 'Old draft', false)}`,
    master: frame('mf', 'm1', 'h', { top: 20, height: 40 }),
    pages: [
      frame('a', 'body', 'l', { top: 300 }) + frame('b', 'note', 'h'),
      frame('c', 'draft', 'h'),
      frame('d', 'threaded', 'h'),
      frame('e', 'threaded', 'l', { extra: 'Visible="false"' }),
    ],
    stories: [
      story('body', run('the body text is longer than the note')),
      story('note', run('old note')),
      story('draft', run('old draft')),
      story('threaded', run('threaded text')),
      story('m1', run('old heading')),
    ],
  })

  expect(document.conditions).toMatchObject([{ name: 'layer:Old-draft', label: 'Old draft' }])
  expect(document.defaultEdition).toBe('as-exported')
  const exported = shown(document)
  expect(exported).toContain('the body text')
  expect(exported).toContain('threaded text')
  for (const hidden of ['old note', 'old draft', 'old heading']) expect(exported).not.toContain(hidden)
  const everything = JSON.stringify(document)
  for (const kept of ['old note', 'old draft', 'old heading']) expect(everything).toContain(kept)
  expect(report.layers).toEqual([
    { name: 'Layer 1', visible: true, printable: false, items: 2 },
    { name: 'Old draft', visible: false, printable: true, items: 4, condition: 'layer:Old-draft' },
  ])
  expect(report.unmappedFeatures['hiddenLayerFrame']).toEqual(['threaded'])
  expect(report.unmappedFeatures['hiddenItem']).toHaveLength(1)
})

test('a file with no conditions and no hidden layer declares none', async () => {
  const { document, report } = await imported({
    design: layer('l', 'Layer 1', true),
    pages: [frame('f', 'u', 'l')],
    stories: [story('u', run('text'))],
  })

  expect(document.conditions).toEqual([])
  expect(document.editions).toEqual([])
  expect(document.defaultEdition).toBeUndefined()
  expect(JSON.stringify(document)).not.toContain('data-segnavia-condition')
  expect(Object.keys(report.unsupportedElements)).toEqual(['Preferences'])
})

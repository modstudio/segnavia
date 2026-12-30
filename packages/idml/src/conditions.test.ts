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

const conditionSet = (name: string, pairs: [string, boolean][]) => {
  const entries = pairs.map(([id, visible]) => `<VisibilityPair Condition="Condition/${id}" Visibility="${String(visible)}" />`).join('')
  const list = `<Properties><SetConditions>${entries}</SetConditions></Properties>`
  return `<ConditionSet Self="ConditionSet/${name}" Name="${name}">${list}</ConditionSet>`
}

const closed = (range: string) => range.replace('</CharacterStyleRange>', '<Br/></CharacterStyleRange>')

// The file wraps the text its conditions hide in a paragraph range of its own, inside a run.
const hiddenText = (...runs: string[]) =>
  `<CharacterStyleRange><HiddenText><ParagraphStyleRange>${runs.join('')}</ParagraphStyleRange></HiddenText></CharacterStyleRange>`

test('conditions, sets and conditional text become definitions, editions and markers', async () => {
  const sets = [
    conditionSet('Answers', [
      ['Teacher%20notes', true],
      ['Student', false],
    ]),
    conditionSet('Stale', [['Gone', true]]),
    conditionSet('Empty', []),
  ].join('')
  const { document, report } = await imported({
    design: `${condition('Teacher notes', false)}${condition('Student', true)}<Condition Self="Condition/c" Name="  "/>${sets}`,
    pages: [frame('f', 'u', 'l')],
    stories: [
      story(
        'u',
        `${run('always ')}${run('teacher', 'Condition/Teacher%20notes')}${run('pupil', 'Condition/Student')}`,
        run('whole', 'Condition/Teacher%20notes'),
        run('stray', 'Condition/Missing'),
        run('either', 'Condition/Teacher%20notes Condition/Student'),
      ),
    ],
  })

  expect(document.conditions).toMatchObject([
    { name: 'Teacher-notes', label: 'Teacher notes' },
    { name: 'Student' },
    { name: 'Condition/c' },
  ])
  expect(document.editions).toMatchObject([
    { name: 'as-exported', conditions: ['Student', 'Condition/c'] },
    { name: 'Answers', conditions: ['Teacher-notes'] },
  ])
  expect(document.defaultEdition).toBe('as-exported')
  expect(report.unmappedFeatures['conditionSet']).toEqual(['Empty', 'Stale'])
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
  expect(Object.keys(report.unknownConditions)).toEqual(['Gone', 'Missing'])
  expect(report.unknownConditions['Missing']?.join()).toContain('Story_u')
  expect(report.unsupportedOverrideProperties).toEqual({})
  expect(Object.keys(report.unsupportedElements)).toEqual(['Preferences'])
})

test('hidden layers become conditions on whole chapters, title-block items and master furniture', async () => {
  const { document, report } = await imported({
    design: `${layer('l', 'Layer 1', true)}${layer('h', 'Old draft', false)}`,
    master: frame('mf', 'm1', 'h', { top: 20, height: 40 }),
    pages: [
      frame('a', 'body', 'l', { top: 300 }) + frame('b', 'note', 'h'),
      frame('c', 'draft', 'h'),
      frame('d', 'threaded', 'h'),
      frame('e', 'threaded', 'l'),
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
    { name: 'Layer 1', visible: true, printable: true, items: 2 },
    { name: 'Old draft', visible: false, printable: true, items: 4, condition: 'layer:Old-draft' },
  ])
  expect(report.unmappedFeatures['hiddenLayerFrame']).toEqual(['threaded'])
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

test('text hidden by a condition is read from its wrapper and left out of the default edition', async () => {
  const ranges = [
    run('before '),
    hiddenText(run('aside ', 'Condition/Web')),
    closed(run('after')),
    hiddenText(closed(run('appendix', 'Condition/Web'))),
    run('last'),
  ]
  const { document, report } = await imported({
    design: condition('Web', false),
    pages: [frame('f', 'u', 'l')],
    stories: [
      { name: 'Stories/Story_u.xml', content: `<Story Self="u"><ParagraphStyleRange>${ranges.join('')}</ParagraphStyleRange></Story>` },
    ],
  })

  const exported = shown(document)
  for (const kept of ['before', 'after', 'last']) expect(exported).toContain(kept)
  expect(exported).not.toContain('aside')
  expect(exported).not.toContain('appendix')
  expect(exported.match(/<p[ >]/g)).toHaveLength(2)
  expect(JSON.stringify(document)).toContain('aside')
  expect(JSON.stringify(document)).toContain('appendix')
  expect(Object.keys(report.unsupportedElements)).toEqual(['Preferences'])
})

test('an anchored frame on a hidden layer is left out of the default edition', async () => {
  const anchored = `<CharacterStyleRange><TextFrame Self="t" ParentStory="box" ItemLayer="h"><PathGeometry>
    <PathPointType Anchor="0 0"/><PathPointType Anchor="100 20"/></PathGeometry></TextFrame></CharacterStyleRange>`
  const { document } = await imported({
    design: `${layer('l', 'Layer 1', true)}${layer('h', 'Draft', false)}`,
    pages: [frame('f', 'u', 'l')],
    stories: [story('u', `${run('body ')}${anchored}`), story('box', run('boxed'))],
  })

  expect(shown(document)).toContain('body')
  expect(shown(document)).not.toContain('boxed')
  expect(JSON.stringify(document)).toContain('boxed')
})

test('a hidden story leading a title block leaves the block shown', async () => {
  const { document } = await imported({
    design: `${layer('l', 'Layer 1', true)}${layer('h', 'Draft', false)}`,
    pages: [frame('a', 'long', 'h', { top: 300, height: 400 }) + frame('b', 'head', 'l')],
    stories: [story('long', run('a long draft that nobody sees')), story('head', run('title'))],
  })

  const exported = shown(document)
  expect(exported).toContain('idml-title-block')
  expect(exported).toContain('title')
  expect(exported).not.toContain('nobody sees')
})

test('a layer that does not print is left out of the default edition as a hidden one is', async () => {
  const { document, report } = await imported({
    design: `${layer('l', 'Layer 1', true)}${layer('n', 'Editor notes', true, false)}`,
    master: frame('mf', 'm1', 'n', { top: 20, height: 40 }),
    pages: [frame('a', 'body', 'l', { top: 300 }) + frame('b', 'note', 'n'), frame('c', 'query', 'n')],
    stories: [
      story('body', run('the body text is longer than the note')),
      story('note', run('margin note')),
      story('query', run('open query')),
      story('m1', run('proof stamp')),
    ],
  })

  expect(document.conditions).toMatchObject([{ name: 'layer:Editor-notes', label: 'Editor notes' }])
  for (const left of ['margin note', 'open query', 'proof stamp']) {
    expect(shown(document)).not.toContain(left)
    expect(JSON.stringify(document)).toContain(left)
  }
  expect(report.layers[1]).toEqual({
    name: 'Editor notes',
    visible: true,
    printable: false,
    items: 3,
    condition: 'layer:Editor-notes',
  })
})

test('a switched-off item contributes no text, on a page, on a master or anchored', async () => {
  const off = { extra: 'Visible="false"' }
  const anchored = (id: string, parent: string) => `<TextFrame Self="${id}" ParentStory="${parent}"><PathGeometry>
    <PathPointType Anchor="0 0"/><PathPointType Anchor="100 20"/></PathGeometry></TextFrame>`
  const objects = [
    `<CharacterStyleRange><Group Visible="false">${anchored('g', 'grouped')}</Group></CharacterStyleRange>`,
    `<CharacterStyleRange>${anchored('s', 'inline').replace('<TextFrame', '<TextFrame Visible="false"')}</CharacterStyleRange>`,
  ].join('')
  const { document, report } = await imported({
    design: layer('l', 'Layer 1', true),
    master: frame('mf', 'm1', 'l', { top: 20, height: 40, ...off }),
    pages: [
      frame('a', 'body', 'l', { top: 300 }) + frame('b', 'alone', 'l', off) + frame('c', 'kept', 'l', off),
      frame('d', 'gone', 'l', off),
      frame('e', 'kept', 'l'),
    ],
    stories: [
      story('body', `${run('body ')}${objects}`),
      story('alone', run('beside the body')),
      story('gone', run('a page of its own')),
      story('kept', run('also shown')),
      story('grouped', run('in a group')),
      story('inline', run('boxed aside')),
      story('m1', run('old heading')),
    ],
  })

  const everything = JSON.stringify(document)
  for (const left of ['beside the body', 'a page of its own', 'in a group', 'boxed aside', 'old heading']) {
    expect(everything).not.toContain(left)
  }
  expect(everything).toContain('also shown')
  expect(document.conditions).toEqual([])
  expect(report.unmappedFeatures['hiddenItem']).toHaveLength(6)
  expect(Object.keys(report.unsupportedElements).sort()).toEqual(['Group', 'Preferences'])
})

test('a file whose every story is switched off is refused for that, not for having none', async () => {
  const off = imported({
    design: layer('l', 'Layer 1', true),
    pages: [frame('f', 'u', 'l', { extra: 'Visible="false"' })],
    stories: [story('u', run('text'))],
  })

  const refused = await off.then(
    () => '',
    (error: unknown) => String(error),
  )

  expect(refused).toContain('switched off; switch on a page item')
})

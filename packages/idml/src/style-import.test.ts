import { expect, test } from 'bun:test'
import { Document } from '@segnavia/format'
import { importIdml } from './import.ts'
import { ReportCollector } from './report.ts'
import { testZip } from './zip.test-helper.ts'

const paragraphStyle = (name: string, basedOn?: string, attributes = 'PointSize="10"'): string =>
  `<ParagraphStyle Self="ParagraphStyle/${name}" Name="${name}" ${basedOn ? `BasedOn="ParagraphStyle/${basedOn}"` : ''} ${attributes}/>`

const range = (paragraph: string, character: string, text: string): string =>
  [
    `<ParagraphStyleRange AppliedParagraphStyle="ParagraphStyle/${paragraph}">`,
    `<CharacterStyleRange AppliedCharacterStyle="CharacterStyle/${character}"><Content>${text}</Content></CharacterStyleRange>`,
    '</ParagraphStyleRange>',
  ].join('')

async function imported(styles: string[], story: string, fonts: string[] = []) {
  const designmap = [
    '<Document Self="styles"><DocumentPreference PageWidth="396" PageHeight="612" FacingPages="false"/>',
    '<idPkg:Spread src="Spreads/Spread.xml"/><idPkg:Styles src="Resources/Styles.xml"/><idPkg:Story src="Stories/Story.xml"/></Document>',
  ].join('')
  const spread = '<Spread Self="s"><Page Self="p" GeometricBounds="0 0 612 396"/><TextFrame ParentStory="story"/></Spread>'
  const bytes = await testZip([
    { name: 'mimetype', content: 'application/vnd.adobe.indesign-idml-package' },
    { name: 'designmap.xml', content: designmap },
    { name: 'Spreads/Spread.xml', content: spread },
    { name: 'Resources/Styles.xml', content: `<idPkg:Styles>${styles.join('')}</idPkg:Styles>` },
    { name: 'Stories/Story.xml', content: `<Story Self="story">${story}</Story>` },
  ])
  return importIdml(bytes, {
    font: ({ family }) => {
      fonts.push(family)
      return { app: 'body' }
    },
  })
}

test('imports named styles as linked text styles that runs and paragraphs carry', async () => {
  const { document, report } = await imported(
    [
      '<CharacterStyle Self="CharacterStyle/Mark" Name="Group:Name 12" PointSize="8"/>',
      paragraphStyle('Group:Name / 12'),
      paragraphStyle('Child', 'Group:Name / 12', 'SpaceAfter="2"'),
    ],
    range('Child', 'Mark', 'text'),
  )
  expect(report.styleNames).toEqual({ 'Group:Name / 12': ['group-name-12-2'], 'Group:Name 12': ['group-name-12'], Child: ['child'] })
  expect(document.style?.textStyles).toEqual({
    'group-name-12': { kind: 'character', fontSize: { value: 8, unit: 'pt' } },
    'group-name-12-2': { kind: 'paragraph', fontSize: { value: 10, unit: 'pt' } },
    child: { kind: 'paragraph', basedOn: 'group-name-12-2', spaceAfter: { value: 2, unit: 'pt' } },
  })
  const html = JSON.stringify(document.children)
  expect(html).toContain('<p class=\\"segnavia-style-child\\"')
  expect(html).toContain('<span class=\\"segnavia-style-group-name-12\\">text</span>')
  expect(report.styleInheritance).toEqual({})
})

test('keeps an unused style without asking for its font or reporting on it', async () => {
  const fonts: string[] = []
  const { document, report } = await imported(
    [
      paragraphStyle('Used'),
      paragraphStyle('Unused', undefined, 'AppliedFont="Spare" FontStyle="Bold" RuleAbove="true" SpaceAfter="1" LeftIndent="3"'),
    ],
    range('Used', 'none', 'text'),
    fonts,
  )
  expect(document.style?.textStyles?.['unused']).toEqual({ kind: 'paragraph', fontWeight: 700, spaceAfter: { value: 1, unit: 'pt' } })
  expect(document.style?.css).toContain('.segnavia-style-unused{padding-inline-start:3pt}')
  expect(fonts).toEqual([])
  expect(report.fonts).toEqual([])
  expect(report.unsupportedStyleProperties).toEqual({})
})

test('repairs faulty inheritance, reports it and still imports a parsing document', async () => {
  const chain = Array.from({ length: 10 }, (_, index) =>
    paragraphStyle(
      `Link ${String(index)}`,
      [undefined, `Link ${String(index - 1)}`][Math.min(index, 1)],
      `PointSize="${String(10 + index)}"`,
    ),
  )
  const { document, report } = await imported(
    [paragraphStyle('Loop', 'Back'), paragraphStyle('Back', 'Loop'), paragraphStyle('Orphan', 'Missing'), ...chain],
    range('Orphan', 'none', 'text'),
  )
  expect(report.styleInheritance).toEqual({ cycle: ['Back', 'Loop'], depth: ['Link 9'], unknownParent: ['Orphan'] })
  expect(Document.parse(document)).toEqual(document)
  expect(document.style?.textStyles?.['back']?.basedOn).toBeUndefined()
  expect(document.style?.textStyles?.['link-9']).toEqual({ kind: 'paragraph', fontSize: { value: 19, unit: 'pt' } })
  expect(document.style?.textStyles?.['link-8']?.basedOn).toBe('link-7')
})

test('lists every text style a shared IDML name became, in file order', async () => {
  const { report } = await imported(
    ['<CharacterStyle Self="CharacterStyle/Shared" Name="Shared"/>', paragraphStyle('Shared')],
    range('Shared', 'Shared', 'text'),
  )
  expect(report.styleNames).toEqual({ Shared: ['shared', 'shared-2'] })
  expect(new ReportCollector(report).data().styleNames).toEqual(report.styleNames)
})

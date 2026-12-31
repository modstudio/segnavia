import { expect, test } from 'bun:test'
import { findActiveContent, sanitize } from '@segnavia/html'
import { Element } from 'domhandler'
import { parseDocument } from 'htmlparser2'
import { FramePreferenceIndex } from './frame-preferences.ts'
import { ReportCollector } from './report.ts'
import { storyHtml } from './stories.ts'
import { parseStories } from './story-model.ts'
import { StyleMapper } from './styles.ts'
import { TableStyleMapper } from './table-styles.ts'
import type { IdmlStyle, IdmlTextNode } from './types.ts'

const node = (name: string, children: IdmlTextNode[] = [], attributes: Record<string, string> = {}, text?: string): IdmlTextNode => ({
  name,
  attributes,
  children,
  ...(text === undefined ? {} : { text }),
  location: `Story/${name}`,
})

const paragraphStyle: IdmlStyle = {
  id: 'p',
  name: 'Body',
  kind: 'paragraph',
  properties: { ParagraphDirection: 'RightToLeftDirection', AppliedLanguage: '$ID/Hebrew', SpanColumnType: 'SingleColumn' },
  location: 'Styles#p',
}

function parsedStory(content: string, report: ReportCollector): IdmlTextNode {
  const document = parseDocument(
    `<Story Self="master"><ParagraphStyleRange><CharacterStyleRange>${content}</CharacterStyleRange></ParagraphStyleRange></Story>`,
    { xmlMode: true },
  )
  const story = document.children.find((child): child is Element => child instanceof Element)
  if (!story) throw new Error('test story did not parse')
  const parsed = parseStories([{ name: 'Stories/master.xml', all: [story] }], new FramePreferenceIndex(), report)[0]?.root
  if (!parsed) throw new Error('test story model was not built')
  return parsed
}

test('splits paragraphs at nested Br nodes, preserves line separators, and escapes content', () => {
  const report = new ReportCollector()
  const styles = new StyleMapper([paragraphStyle], [], report, 'rtl')
  const root = node('Story', [
    node(
      'ParagraphStyleRange',
      [
        node('CharacterStyleRange', [node('Content', [], {}, '<script>one\u2028line'), node('Br'), node('Content', [], {}, 'two')]),
        node('Br'),
      ],
      { AppliedParagraphStyle: 'p' },
    ),
  ])
  const result = storyHtml({ id: 'story', root, frame: { columns: 2, gutter: 12 } }, styles, report, 'rtl', 'he')
  expect(result.html).toBe(
    '<p class="segnavia-style-body" data-columns="2">&lt;script&gt;one<br>line</p><p class="segnavia-style-body" data-columns="2">two</p>',
  )
  expect(findActiveContent(result.html)).toEqual([])
  expect(sanitize(result.html)).toBe(result.html)
})

test('emits columns, language and direction only where they differ and counts omitted content', () => {
  const report = new ReportCollector()
  const styles = new StyleMapper(
    [
      paragraphStyle,
      {
        ...paragraphStyle,
        id: 'en',
        name: 'English',
        properties: { ParagraphDirection: 'LeftToRightDirection', AppliedLanguage: '$ID/English: USA', SpanColumnType: 'SpanColumns' },
      },
    ],
    [],
    report,
    'rtl',
  )
  const root = node('Story', [
    node('ParagraphStyleRange', [node('Content', [], {}, 'עברית')], { AppliedParagraphStyle: 'p' }),
    node('ParagraphStyleRange', [node('Content', [], {}, 'English'), node('Table')], { AppliedParagraphStyle: 'en' }),
  ])
  const result = storyHtml({ id: 'story', root, frame: { columns: 2, gutter: 10 } }, styles, report, 'rtl', 'he')
  expect(result.html).toContain('<p class="segnavia-style-body" data-columns="2">עברית</p>')
  expect(result.html).toContain('<p class="segnavia-style-english" dir="ltr" lang="en-US">English</p>')
  expect(report.data().unsupportedElements).toEqual({ Table: 1 })
})

test('splits a paragraph around a table and preserves reported cell paragraph boundaries', () => {
  const report = new ReportCollector()
  const english: IdmlStyle = {
    ...paragraphStyle,
    id: 'en',
    name: 'English',
    properties: { ParagraphDirection: 'LeftToRightDirection', AppliedLanguage: '$ID/English: USA' },
  }
  const character: IdmlStyle = {
    id: 'strong',
    name: 'Strong',
    kind: 'character',
    properties: { PointSize: '11' },
    location: 'Styles#strong',
  }
  const tableStyle: IdmlStyle = { id: 'table', name: 'Ledger', kind: 'table', properties: {}, location: 'Styles#table' }
  const allStyles = [paragraphStyle, english, character, tableStyle]
  const styles = new StyleMapper(allStyles, [], report, 'rtl')
  const tables = new TableStyleMapper(allStyles, [], report, (css) => styles.cssOverrideClass(css))
  const table = node(
    'Table',
    [
      node('Column', [], { SingleColumnWidth: '60' }),
      node(
        'Cell',
        [
          node(
            'ParagraphStyleRange',
            [
              node('CharacterStyleRange', [node('Content', [], {}, 'Cell')], { AppliedCharacterStyle: 'strong' }),
              node('Br'),
              node('Content', [], {}, 'Second'),
              node('Table'),
            ],
            { AppliedParagraphStyle: 'en' },
          ),
        ],
        { Name: '0:0' },
      ),
      node('Row', [], {}),
    ],
    { AppliedTableStyle: 'table', BodyRowCount: '1' },
  )
  const root = node('Story', [
    node('ParagraphStyleRange', [node('Content', [], {}, 'Before'), table, node('Content', [], {}, 'After')], {
      AppliedParagraphStyle: 'p',
    }),
  ])
  const result = storyHtml({ id: 'story', root }, styles, report, 'rtl', 'he', { tableStyles: tables })
  expect(result.html).toBe(
    [
      '<p class="segnavia-style-body">Before</p>',
      '<table class="idml-t-ledger" dir="ltr"><colgroup><col style="width:60pt"></colgroup><tbody><tr><td>',
      '<p class="segnavia-style-english" dir="ltr" lang="en-US"><span class="segnavia-style-strong">Cell</span></p>',
      '<p class="segnavia-style-english" dir="ltr" lang="en-US">Second</p></td></tr></tbody></table>',
      '<p class="segnavia-style-body">After</p>',
    ].join(''),
  )
  expect(report.data().unsupportedElements).toEqual({ Table: 1 })
})

test('deduplicates override classes across paragraphs and counts unmapped properties', () => {
  const report = new ReportCollector()
  const styles = new StyleMapper([paragraphStyle], [], report, 'rtl')
  const root = node('Story', [
    node('ParagraphStyleRange', [node('Content', [], {}, 'א')], { AppliedParagraphStyle: 'p', PointSize: '14', RuleAbove: 'true' }),
    node('ParagraphStyleRange', [node('Content', [], {}, 'ב')], { AppliedParagraphStyle: 'p', PointSize: '14', RuleAbove: 'true' }),
  ])
  const result = storyHtml({ id: 'story', root }, styles, report, 'rtl', 'he')
  expect(result.html.match(/idml-o-1/g)).toHaveLength(2)
  expect(report.data().unsupportedOverrideProperties).toEqual({ RuleAbove: 2 })
})

test('an unstyled run resets paragraph capitals even when Normal matches the character root', () => {
  const report = new ReportCollector()
  const characterRoot: IdmlStyle = {
    id: 'c0',
    name: '$ID/[No character style]',
    kind: 'character',
    properties: { Capitalization: 'Normal' },
    location: 'Styles#c0',
  }
  const paragraph = { ...paragraphStyle, properties: { ...paragraphStyle.properties, Capitalization: 'SmallCaps' } }
  const styles = new StyleMapper([paragraph, characterRoot], [], report, 'rtl')
  const run = node('CharacterStyleRange', [node('Content', [], {}, 'Mixed')], { Capitalization: 'Normal' })
  const root = node('Story', [node('ParagraphStyleRange', [run], { AppliedParagraphStyle: 'p' })])
  const result = storyHtml({ id: 'story', root }, styles, report, 'rtl', 'he')
  expect(result.html).toContain('<span class="idml-o-1">Mixed</span>')
  expect(styles.css()).toContain('.idml-o-1{text-transform:none;font-variant-caps:normal}')
})

test('maps a character style and a local character override onto one span', () => {
  const report = new ReportCollector()
  const characterStyle: IdmlStyle = {
    id: 'strong',
    name: 'Strong',
    kind: 'character',
    properties: { PointSize: '11', Tracking: '50' },
    location: 'Styles#strong',
  }
  const styles = new StyleMapper([paragraphStyle, characterStyle], [], report, 'rtl')
  const root = node('Story', [
    node(
      'ParagraphStyleRange',
      [node('CharacterStyleRange', [node('Content', [], {}, 'מודגש')], { AppliedCharacterStyle: 'strong', PointSize: '13' })],
      {
        AppliedParagraphStyle: 'p',
      },
    ),
  ])
  const result = storyHtml({ id: 'story', root }, styles, report, 'rtl', 'he')
  expect(result.html).toContain('<span class="segnavia-style-strong idml-o-1">מודגש</span>')
  expect(styles.sheet().textStyles['strong']).toEqual({
    kind: 'character',
    fontSize: { value: 11, unit: 'pt' },
    letterSpacing: { value: 0.05, unit: 'em' },
  })
  expect(styles.css()).toContain('.idml-o-1{font-size:13pt}')
})

test('uses story direction before content and content direction when the story has none', () => {
  const plainStyle: IdmlStyle = { ...paragraphStyle, id: 'plain', name: 'Plain', properties: {} }
  const root = node('Story', [node('ParagraphStyleRange', [node('Content', [], {}, 'עברית')], { AppliedParagraphStyle: 'plain' })])

  const storyStyles = new StyleMapper([plainStyle], [], new ReportCollector(), 'rtl')
  expect(storyHtml({ id: 'story', root, direction: 'ltr' }, storyStyles, new ReportCollector(), 'rtl', undefined).html).toContain(
    'dir="ltr"',
  )

  const contentStyles = new StyleMapper([plainStyle], [], new ReportCollector(), 'rtl')
  expect(storyHtml({ id: 'story', root }, contentStyles, new ReportCollector(), 'rtl', undefined).html).not.toContain('dir=')
})

test('omits and reports column counts outside the Book HTML range once per frame', () => {
  const report = new ReportCollector()
  const styles = new StyleMapper([paragraphStyle], [], report, 'rtl')
  const root = node('Story', [
    node('ParagraphStyleRange', [node('Content', [], {}, 'א')], { AppliedParagraphStyle: 'p' }),
    node('ParagraphStyleRange', [node('Content', [], {}, 'ב')], { AppliedParagraphStyle: 'p' }),
  ])
  const result = storyHtml({ id: 'story', root, frame: { columns: 5, gutter: 10, location: 'Spread#frame' } }, styles, report, 'rtl', 'he')
  expect(result.html).not.toContain('data-columns')
  expect(report.data().unsupportedElements).toEqual({ 'TextColumnCount:5': 1 })
  expect(report.data().locations['element:TextColumnCount:5']).toEqual(['Spread#frame'])
})

test('walks a tagged story wrapper and defaults an unset span to one frame column run', () => {
  const report = new ReportCollector()
  const plainStyle: IdmlStyle = { ...paragraphStyle, properties: {}, id: 'plain', name: 'Plain' }
  const styles = new StyleMapper([plainStyle], [], report, 'ltr')
  const root = node('Story', [
    node('XMLElement', [node('ParagraphStyleRange', [node('Content', [], {}, 'Tagged')], { AppliedParagraphStyle: 'plain' })]),
  ])
  const result = storyHtml({ id: 'tagged', root, frame: { columns: 2, gutter: 8 } }, styles, report, 'ltr', undefined)
  expect(result.html).toBe('<p class="segnavia-style-plain" data-columns="2">Tagged</p>')
})

test('reports a body processing instruction as a special character', () => {
  const report = new ReportCollector()
  const styles = new StyleMapper([paragraphStyle], [], report, 'rtl')
  const root = node('Story', [node('ParagraphStyleRange', [node('#processing-instruction', [], {}, '?ACE 7?')])])
  storyHtml({ id: 'special', root }, styles, report, 'rtl', undefined)
  expect(report.data().unsupportedSpecialCharacters).toEqual({ '?ACE 7?': 1 })
})

test('maps a page-number processing instruction nested in master Content', () => {
  const report = new ReportCollector()
  const styles = new StyleMapper([paragraphStyle], [], report, 'rtl')
  const root = parsedStory('<Content><?ACE 18?></Content>', report)
  const result = storyHtml({ id: 'master', root, master: true }, styles, report, 'rtl', undefined)
  expect(result.html).toContain('data-motif="segnavia:head-template" data-motif-name="segnavia:folio"')
})

test('preserves text and processing instruction order inside Content', () => {
  const report = new ReportCollector()
  const styles = new StyleMapper([paragraphStyle], [], report, 'rtl')
  const root = parsedStory('<Content>A<?ACE 18?>B</Content>', report)
  const result = storyHtml({ id: 'master', root, master: true }, styles, report, 'rtl', undefined)
  expect(result.html).toMatch(/A.*data-motif="segnavia:head-template" data-motif-name="segnavia:folio".*B/)

  const unknownRoot = parsedStory('<Content><?ACE 7?></Content>', report)
  storyHtml({ id: 'unknown', root: unknownRoot, master: true }, styles, report, 'rtl', undefined)
  expect(report.data().unsupportedSpecialCharacters).toEqual({ '?ACE 7?': 1 })
})

test('reports unknown languages and spot colors in their dedicated buckets', () => {
  const report = new ReportCollector()
  const styled: IdmlStyle = { ...paragraphStyle, properties: { AppliedLanguage: 'Language/Unknown', FillColor: 'Color/Brand' } }
  const styles = new StyleMapper([styled], [{ id: 'Color/Brand', name: 'Brand', model: 'spot', values: [0, 100, 0, 0] }], report, 'rtl')
  const root = node('Story', [node('ParagraphStyleRange', [node('Content', [], {}, 'Text')], { AppliedParagraphStyle: 'p' })])
  storyHtml({ id: 'reported', root }, styles, report, 'rtl', undefined)
  styles.css()
  expect(report.data().unsupportedLanguages).toEqual({ 'Language/Unknown': 1 })
  expect(report.data().spotColors).toEqual({ Brand: 1 })
})

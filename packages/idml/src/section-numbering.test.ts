import { expect, test } from 'bun:test'
import { bookFromDocument } from '@segnavia/format'
import { chapterTexts } from './chapter-text.test-helper.ts'
import { importIdml } from './import.ts'
import type { IdmlAnswers } from './types.ts'
import { testZip } from './zip.test-helper.ts'

interface FixtureSection {
  /** The page number, from 1, the section starts on. */
  at: number
  style: string
  /** The number it restarts at; a section without one continues the count. */
  restart?: number
  prefix?: string
}

function storyPart(story: string): string {
  const run = `<CharacterStyleRange><Content>${story}</Content></CharacterStyleRange>`
  return `<Story Self="${story}"><ParagraphStyleRange>${run}</ParagraphStyleRange></Story>`
}

// One page per entry, each naming the story it shows, or none.
async function imported(pages: string[], sections: FixtureSection[], answers: IdmlAnswers = { parts: { none: true } }) {
  const stories = [...new Set(pages.filter(Boolean))]
  const sectionXml = sections.map(({ at, style, restart, prefix }) => {
    const numbering = restart === undefined ? 'ContinueNumbering="true"' : `ContinueNumbering="false" PageNumberStart="${String(restart)}"`
    const prefixed = prefix ? `IncludeSectionPrefix="true" SectionPrefix="${prefix}"` : 'IncludeSectionPrefix="false" SectionPrefix=""'
    return `<Section Self="c${String(at)}" PageStart="p${String(at)}" ${numbering} ${prefixed}>
      <Properties><PageNumberStyle type="enumeration">${style}</PageNumberStyle></Properties></Section>`
  })
  const spreads = pages.map((_, index) => `<Spread src="Spreads/Spread_${String(index + 1)}.xml"/>`)
  const listed = stories.map((story) => `<Story src="Stories/Story_${story}.xml"/>`)
  return importIdml(
    await testZip([
      { name: 'mimetype', content: 'application/vnd.adobe.indesign-idml-package' },
      { name: 'designmap.xml', content: `<Document Self="d">${[...sectionXml, ...listed, ...spreads].join('')}</Document>` },
      {
        name: 'Resources/Preferences.xml',
        content: `<Preferences><DocumentPreference PageWidth="600" PageHeight="800" FacingPages="false"/>
          <MarginPreference Top="80" Bottom="80" Left="40" Right="40"/></Preferences>`,
      },
      ...pages.map((story, index) => {
        const id = String(index + 1)
        const corners = ['100 100', '500 700'].map((anchor) => `<PathPointType Anchor="${anchor}"/>`).join('')
        const frame = `<TextFrame Self="f${id}" ParentStory="${story}"><PathGeometry>${corners}</PathGeometry></TextFrame>`
        const page = `<Page Self="p${id}" Name="${id}" GeometricBounds="0 0 800 600"/>`
        return { name: `Spreads/Spread_${id}.xml`, content: `<Spread Self="s${id}">${page}${story ? frame : ''}</Spread>` }
      }),
      ...stories.map((story) => ({
        name: `Stories/Story_${story}.xml`,
        content: storyPart(story),
      })),
    ]),
    { answers },
  )
}

function restartOf(item: object | undefined): unknown {
  const numbering = item && 'numbering' in item ? item.numbering : undefined
  return typeof numbering === 'object' && numbering && 'restart' in numbering ? numbering.restart : undefined
}

async function book(pages: string[], sections: FixtureSection[], answers?: IdmlAnswers) {
  const { document, report } = await imported(pages, sections, answers)
  const lowered = bookFromDocument(document)
  const entries = (items: NonNullable<typeof lowered.body>) =>
    chapterTexts(items).map((text, index) => ({
      text,
      restart: restartOf(items[index]),
    }))
  return {
    numbering: document.numbering,
    front: entries(lowered.frontMatter),
    body: entries(lowered.body),
    report,
  }
}

const roman = { at: 1, style: 'UpperRoman' }
const arabic = (at: number, restart = 1) => ({ at, style: 'Arabic', restart })

test('the sections before the arabic restart are front matter and a later restart restarts its chapter', async () => {
  const result = await book(['a', 'a', 'b', 'c'], [roman, arabic(3), arabic(4, 5)])

  expect(result.numbering).toEqual({ frontMatter: 'roman-upper', body: 'arabic' })
  expect(result.front).toEqual([{ text: 'a', restart: undefined }])
  expect(result.body).toEqual([
    { text: 'b', restart: undefined },
    { text: 'c', restart: 5 },
  ])
  expect(result.report.sectionNumbering).toEqual([])
  expect(Object.keys(result.report.unsupportedElements)).toEqual(['Preferences'])
})

test('a blank title page before the body is kept as front matter in its own system', async () => {
  const result = await book(['', 'a'], [roman, arabic(2)])

  expect(result.numbering).toEqual({ frontMatter: 'roman-upper', body: 'arabic' })
  expect(result.front).toEqual([{ text: '', restart: undefined }])
  expect(result.body).toEqual([{ text: 'a', restart: undefined }])
  expect(result.report.sectionNumbering).toEqual([])
})

test('arabic front matter precedes a Hebrew body, and a body start other than 1 is a restart', async () => {
  const result = await book(
    ['a', 'b'],
    [
      { at: 1, style: 'Arabic' },
      { at: 2, style: 'HebrewBiblical', restart: 3 },
    ],
  )

  expect(result.numbering).toEqual({ frontMatter: 'arabic', body: 'hebrew' })
  expect(result.body).toEqual([{ text: 'b', restart: 3 }])
})

test("a section in another system inside the body takes the body's system and is reported", async () => {
  const result = await book(['a', 'b', 'c'], [roman, arabic(2), { at: 3, style: 'LowerRoman' }])

  expect(result.numbering).toEqual({ frontMatter: 'roman-upper', body: 'arabic' })
  expect(result.body.map((entry) => entry.text)).toEqual(['b', 'c'])
  expect(result.report.sectionNumbering).toEqual([{ section: 'c3', page: '3', reason: 'style' }])
})

test('a prefix, a refused start and an unsupported style are reported with their pages', async () => {
  const result = await book(
    ['a', 'b', 'c'],
    [
      { ...roman, prefix: 'A-' },
      { at: 2, style: 'UpperRoman', restart: 4000 },
      { at: 3, style: 'UpperLetters' },
    ],
  )

  expect(result.body.map((entry) => entry.restart)).toEqual([undefined, undefined, undefined])
  expect(result.report.sectionNumbering).toEqual([
    { section: 'c1', page: '1', reason: 'prefix' },
    { section: 'c2', page: '2', reason: 'restart' },
    { section: 'c3', page: '3', reason: 'style' },
  ])
})

test('a restart inside a chapter is reported and not moved to another chapter', async () => {
  const result = await book(
    ['a', 'a', 'b'],
    [
      { at: 1, style: 'Arabic' },
      { at: 2, style: 'Arabic', restart: 7 },
    ],
  )

  expect(result.body.map((entry) => entry.restart)).toEqual([undefined, undefined])
  expect(result.report.sectionNumbering).toEqual([{ section: 'c2', page: '2', reason: 'insideChapter' }])
})

test('a chapter running over the start of the body leaves no front matter', async () => {
  const result = await book(['a', 'a'], [roman, arabic(2)])

  expect(result.numbering).toEqual({ body: 'arabic' })
  expect(result.front).toEqual([])
  expect(result.report.sectionNumbering).toEqual([
    { section: 'c1', page: '1', reason: 'style' },
    { section: 'c2', page: '2', reason: 'insideChapter' },
  ])
})

test('a file with no section, or one that continues the count, states no numbering', async () => {
  for (const sections of [[], [{ at: 1, style: 'Arabic' }]]) {
    const result = await book(['a', 'b'], sections)
    expect(result.numbering).toBeUndefined()
    expect(result.front).toEqual([])
    expect(result.report.sectionNumbering).toEqual([])
  }
})

test('a chapter running across the body start states no front matter for the chapters before it', async () => {
  const result = await book(['a', 'b', 'b', 'c'], [roman, arabic(3)])

  expect(result.numbering).toEqual({ body: 'arabic' })
  expect(result.front).toEqual([])
  expect(result.body.map((entry) => entry.text)).toEqual(['a', 'b', 'c'])
  expect(result.report.sectionNumbering).toEqual([
    { section: 'c1', page: '1', reason: 'style' },
    { section: 'c3', page: '3', reason: 'insideChapter' },
  ])
})

test("a restart on a part opener's page is reported and not moved into the part", async () => {
  const result = await imported(['a', 'b', 'c'], [{ at: 1, style: 'Arabic' }, arabic(2, 5)], {
    parts: { pages: ['2'] },
    titles: { firstParagraph: true },
  })

  expect(result.report.sectionNumbering).toEqual([{ section: 'c2', page: '2', reason: 'partOpener' }])
})

test('a restart on a page where no chapter starts is reported', async () => {
  const result = await book(['a', '', 'b'], [{ at: 1, style: 'Arabic' }, arabic(2, 5)])

  expect(result.body.map((entry) => entry.restart)).toEqual([undefined, undefined])
  expect(result.report.sectionNumbering).toEqual([{ section: 'c2', page: '2', reason: 'noChapterStart' }])
})

test('a section whose start page is not in the file is reported', async () => {
  const result = await book(['a'], [arabic(9)])

  expect(result.report.sectionNumbering).toEqual([{ section: 'c9', page: 'p9', reason: 'unknownPage' }])
})

test('a start that is not a number is reported as a refused restart', async () => {
  const result = await book(['a'], [arabic(1, Number.NaN)])

  expect(result.report.sectionNumbering).toEqual([{ section: 'c1', page: '1', reason: 'restart' }])
})

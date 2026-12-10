import { describe, expect, test } from 'bun:test'
import { block, flow, input, settings, win } from './paginate-book.test-helper.ts'
import { paginateBook } from './paginate-book.ts'

function displayedFlow(page: ReturnType<typeof paginateBook>['pages'][number]): string {
  return page.windows[0]?.flow ?? page.flow
}

describe('paginateBook page structures', () => {
  test('a figure or table with keep-together that fits stays whole', () => {
    const prefix = block('text', 'p', 1, 1, 4, 0)
    const figure = block('figure', 'figure', 1, 2, 4, 40, { keepTogether: true })
    const table = block('table', 'table', 1, 3, 4, 80, { keepTogether: true })
    const pages = paginateBook(
      input({ geometry: { textHeight: 50, notesGap: 10 }, flows: [flow('c1', 'chapter', [prefix, figure, table])] }),
    ).pages
    expect(pages.map((page) => page.windows)).toEqual([[win('c1', 0, 40, 0)], [win('c1', 40, 80, 0)], [win('c1', 80, 120, 0)]])
  })

  test('orphans and widows use the block computed values', () => {
    const pages = paginateBook(
      input({ flows: [flow('c1', 'chapter', [block('text', 'p', 1, 1, 11, 0, { orphans: 2, widows: 2 })])] }),
    ).pages
    expect(pages.map((page) => page.windows)).toEqual([[win('c1', 0, 50, 0)], [win('c1', 50, 90, 0)], [win('c1', 90, 110, 0)]])
  })

  test('orphans and widows do not come from the book settings', () => {
    const pages = paginateBook(
      input({
        settings: { ...settings, rectoOpenings: false, orphans: 3, widows: 3 },
        flows: [flow('c1', 'chapter', [block('text', 'p', 1, 1, 11, 0, { orphans: 3, widows: 3 })])],
      }),
    ).pages
    expect(pages.map((page) => page.windows)).toEqual([[win('c1', 0, 50, 0)], [win('c1', 50, 80, 0)], [win('c1', 80, 110, 0)]])
  })

  test('a table taller than the text area splits and reserves its header', () => {
    const table = block('table', 'table', 1, 1, 11, 0)
    for (const line of table.lines.slice(1)) line.headerHeight = 10
    const pages = paginateBook(input({ flows: [flow('c1', 'chapter', [table])] })).pages
    expect(pages.map((page) => ({ window: page.windows[0], header: page.headerRepeat }))).toEqual([
      { window: win('c1', 0, 50, 0), header: undefined },
      { window: win('c1', 50, 90, 10), header: 10 },
      { window: win('c1', 90, 110, 10), header: 10 },
    ])
  })

  test('an oversized line is refused by name', () => {
    const figure = block('figure', 'img', 1, 2, 1, 0, { columns: 2, lines: [{ top: 0, bottom: 80 }] })
    const result = paginateBook(input({ flows: [flow('c1', 'chapter', [figure])] }))
    expect(result.pages).toEqual([])
    expect(result.refusals).toEqual([
      {
        tag: 'img',
        position: { chapter: 1, block: 2 },
        message:
          'The img at chapter 1 block 2 could not establish a fit in the "segnavia:opener" opener parent\'s 50px text area; ' +
          'shorten it or increase the text-area height to clear this refusal.',
      },
    ])
  })

  test('recto openings insert blanks in left-to-right and right-to-left', () => {
    const chapter = (id: string, chapter: number) => flow(id, 'chapter', [block('text', 'p', chapter, 1, 3, 0)], id)
    for (const direction of ['ltr', 'rtl'] as const) {
      const pages = paginateBook(input({ settings: { ...settings, direction }, flows: [chapter('c1', 1), chapter('c2', 2)] })).pages
      expect(
        pages.map((page) => ({
          kind: page.kind,
          number: page.number,
          blank: page.blank,
          opener: page.sectionOpening,
          sequence: page.sequence,
        })),
      ).toEqual([
        { kind: 'body', number: 1, blank: false, opener: true, sequence: 'body' },
        { kind: 'blank', number: 2, blank: true, opener: false, sequence: 'body' },
        { kind: 'body', number: 3, blank: false, opener: true, sequence: 'body' },
      ])
    }
  })

  test('an oversized pre is refused by tag, chapter and position', () => {
    const result = paginateBook(
      input({ flows: [flow('c1', 'chapter', [block('text', 'pre', 1, 1, 1, 0, { lines: [{ top: 0, bottom: 80 }] })])] }),
    )
    expect(result.pages).toEqual([])
    expect(result.refusals).toEqual([
      {
        tag: 'pre',
        position: { chapter: 1, block: 1 },
        message:
          'The pre at chapter 1 block 1 could not establish a fit in the "segnavia:opener" opener parent\'s 50px text area; ' +
          'shorten it or increase the text-area height to clear this refusal.',
      },
    ])
  })

  test('front matter is planned after contents and gets a trailing blank', () => {
    const contents = flow('toc', 'contents', [block('text', 'p', 0, 1, 2, 0)], 'Contents')
    const preface = flow('preface', 'front', [block('text', 'p', 0, 2, 6, 0)], 'Preface')
    const chapter = flow('c1', 'chapter', [block('text', 'p', 1, 1, 12, 0)], 'One')
    const pages = paginateBook(input({ settings, flows: [preface, contents, chapter] })).pages
    expect(
      pages.map((page) => ({
        kind: page.kind,
        number: page.number,
        sequence: page.sequence,
        flow: displayedFlow(page),
        blank: page.blank,
      })),
    ).toEqual([
      { kind: 'front', number: 1, sequence: 'front', flow: 'preface', blank: false },
      { kind: 'front', number: 2, sequence: 'front', flow: 'preface', blank: false },
      { kind: 'front', number: 3, sequence: 'front', flow: 'toc', blank: false },
      { kind: 'blank', number: 4, sequence: 'front', flow: 'toc', blank: true },
      { kind: 'body', number: 1, sequence: 'body', flow: 'c1', blank: false },
      { kind: 'body', number: 2, sequence: 'body', flow: 'c1', blank: false },
      { kind: 'body', number: 3, sequence: 'body', flow: 'c1', blank: false },
    ])
  })

  test('a front-division part flow stays in the front sequence', () => {
    const part = { ...flow('part', 'part', [block('text', 'p', 0, 1, 2, 0)], 'Part'), sequence: 'front' as const }
    const chapter = flow('c1', 'chapter', [block('text', 'p', 1, 1, 3, 0)], 'One')
    const pages = paginateBook(input({ settings, flows: [part, chapter] })).pages
    expect(pages.map((page) => ({ flow: page.flow, sequence: page.sequence, number: page.number }))).toEqual([
      { flow: 'part', sequence: 'front', number: 1 },
      { flow: 'part', sequence: 'front', number: 2 },
      { flow: 'c1', sequence: 'body', number: 1 },
    ])
  })

  test('an odd front-matter count gets a trailing blank so the body opens on a recto', () => {
    const contents = flow('toc', 'contents', [block('text', 'p', 0, 1, 2, 0)])
    const chapter = flow('c1', 'chapter', [block('text', 'p', 1, 1, 3, 0)])
    const pages = paginateBook(input({ settings, flows: [contents, chapter] })).pages
    expect(pages.map((page) => ({ kind: page.kind, number: page.number, sequence: page.sequence }))).toEqual([
      { kind: 'front', number: 1, sequence: 'front' },
      { kind: 'blank', number: 2, sequence: 'front' },
      { kind: 'body', number: 1, sequence: 'body' },
    ])
  })
})


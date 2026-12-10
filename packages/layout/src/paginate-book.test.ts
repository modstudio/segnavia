import { describe, expect, test } from 'bun:test'
import { block, flow, input, note, settings, win } from './paginate-book.test-helper.ts'
import { paginateBook, paginateScript } from './paginate-book.ts'
import type { PaginateBookInput } from './paginate-types.ts'
import { evaluateScript } from './evaluate-script.test-helper.ts'

async function rebuilt(): Promise<typeof paginateBook> {
  const embedded = await evaluateScript<{ paginateBook: typeof paginateBook }>(paginateScript(), ['paginateBook'])
  return embedded.paginateBook
}
function fixtures(): PaginateBookInput[] {
  return [
    input({ flows: [flow('c1', 'chapter', [block('text', 'p', 1, 1, 12, 0)], 'One')] }),
    input({
      flows: [flow('c1', 'chapter', [block('text', 'p', 1, 1, 8, 0, { footnoteRefs: [{ note: 'n1', line: 5 }] })])],
      notes: [note('n1', 3)],
    }),
    input({
      geometry: { textHeight: 50, notesGap: 10 },
      flows: [flow('c1', 'chapter', [block('text', 'p', 1, 1, 2, 0, { footnoteRefs: [{ note: 'n1', line: 1 }] })])],
      notes: [note('n1', 6)],
    }),
    input({
      settings: {
        ...settings,
        rectoOpenings: false,
        direction: 'rtl',
        endnotePlacement: 'chapter',
        orphans: 2,
        widows: 2,
      },
      notes: [note('n1', 5)],
      flows: [
        flow('toc', 'contents', [block('text', 'p', 0, 1, 2, 0)]),
        flow(
          'c1',
          'chapter',
          [block('heading', 'h2', 1, 1, 1, 0), block('text', 'p', 1, 2, 6, 10, { footnoteRefs: [{ note: 'n1', line: 2 }] })],
          'א',
        ),
        flow('c2', 'chapter', [block('table', 'table', 2, 1, 8, 0)], 'ב'),
        { id: 'spread', kind: 'fixed', pages: 2, parentRules: [{ parent: 'ornament' }] },
        flow('c3', 'chapter', [
          block('text', 'p', 3, 1, 6, 0, {
            columns: 2,
            variables: [
              { name: 'siman', value: 'A', line: 0 },
              { name: 'siman', value: 'B', line: 5 },
            ],
          }),
        ]),
      ],
    }),
    input({ flows: [flow('c1', 'chapter', [block('text', 'p', 1, 1, 6, 0, { columns: 2 })])] }),
    input({ flows: [flow('c1', 'chapter', [block('text', 'p', 1, 1, 12, 0, { columns: 2 })])] }),
    input({
      geometry: { textHeight: 100, notesGap: 10 },
      flows: [
        flow('c1', 'chapter', [
          block('heading', 'h2', 1, 1, 1, 0),
          block('text', 'p', 1, 2, 6, 10, { columns: 2 }),
          block('heading', 'h2', 1, 3, 1, 70),
          block('text', 'p', 1, 4, 4, 80, { columns: 2 }),
        ]),
      ],
    }),
    input({ flows: [flow('c1', 'chapter', [block('text', 'p', 1, 1, 11, 0, { orphans: 3, widows: 3 })])] }),
    input({ flows: [flow('c1', 'chapter', [block('text', 'p', 1, 1, 8, 0, { keepTogether: true })])] }),
    input({
      flows: [
        flow('c1', 'chapter', [
          block('text', 'p', 1, 1, 12, 0, {
            variables: [
              { name: 'siman', value: 'A', line: 0 },
              { name: 'siman', value: 'B', line: 4 },
              { name: 'kavana', value: 'K', line: 2 },
            ],
          }),
        ]),
      ],
    }),
    input({
      settings: { ...settings, direction: 'rtl' },
      flows: [
        flow('c1', 'chapter', [block('text', 'p', 1, 1, 3, 0)], 'One'),
        { id: 'art', kind: 'fixed', pages: 2 },
        flow('c2', 'chapter', [block('text', 'p', 2, 1, 3, 0)], 'Two'),
      ],
    }),
    input({
      geometry: { textHeight: 200, notesGap: 10 },
      flows: [
        flow('c1', 'chapter', [
          block('text', 'p', 1, 0, 3, 0),
          block('text', 'p', 1, 1, 4, 50, { columns: 2 }),
          block('text', 'p', 1, 2, 2, 120),
        ]),
      ],
    }),
    input({
      geometry: { textHeight: 200, notesGap: 10 },
      flows: [
        flow('c1', 'chapter', [
          block('text', 'p', 1, 0, 1, 0, { lines: [{ top: 0, bottom: 20 }] }),
          block('text', 'p', 1, 1, 2, 10, {
            columns: 2,
            lines: [
              { top: 10, bottom: 20 },
              { top: 20, bottom: 30 },
            ],
          }),
          block('text', 'p', 1, 2, 1, 22, { lines: [{ top: 22, bottom: 32 }] }),
        ]),
      ],
    }),
    input({
      settings,
      flows: [
        flow('preface', 'front', [block('text', 'p', 0, 1, 2, 0)]),
        { id: 'dedication', kind: 'fixed', pages: 2, sequence: 'front' },
        flow('toc', 'contents', [block('text', 'p', 0, 2, 2, 0)]),
        flow('c1', 'chapter', [block('text', 'p', 1, 1, 3, 0)]),
      ],
    }),
    input({
      geometry: { textHeight: 200, notesGap: 10 },
      flows: [flow('c1', 'chapter', [block('text', 'p', 1, 1, 4, 0, { columns: 2 }), block('text', 'p', 1, 2, 4, 40, { columns: 2 })])],
    }),
    input({
      flows: [
        flow('c1', 'chapter', [
          block('text', 'p', 1, 1, 2, 0, {
            variables: [
              { name: '__proto__', value: 'P', line: 0 },
              { name: 'constructor', value: 'C', line: 1 },
            ],
          }),
        ]),
      ],
    }),
    input({ flows: [flow('c1', 'chapter', [block('text', 'p', 1, 1, 2, 0, { columns: 13 })])] }),
    input({ flows: [{ id: 'art', kind: 'fixed', pages: Number.POSITIVE_INFINITY }] }),
    input({
      flows: [flow('c1', 'chapter', [block('figure', 'img', 1, 2, 1, 0, { columns: 2, lines: [{ top: 0, bottom: 80 }] })])],
    }),
    input({
      settings,
      flows: [
        flow('preface', 'front', [block('text', 'p', 0, 2, 6, 0)], 'Preface'),
        flow('toc', 'contents', [block('text', 'p', 0, 1, 2, 0)], 'Contents'),
        flow('c1', 'chapter', [block('text', 'p', 1, 1, 12, 0)], 'One'),
      ],
    }),
    input({
      flows: [
        flow('c1', 'chapter', [
          block('text', 'p', 1, 1, 2, 0, { footnoteRefs: [{ note: 'n1', line: 1 }] }),
          block('heading', 'h2', 1, 2, 1, 20),
          block('text', 'p', 1, 3, 4, 30),
        ]),
      ],
      notes: [note('n1', 4)],
    }),
    input({
      flows: [flow('c1', 'chapter', [block('text', 'p', 1, 1, 2, 0, { footnoteRefs: [{ note: 'n1', line: 1 }] })])],
      notes: [
        {
          id: 'n1',
          series: 'footnote',
          lines: [
            { top: 0, bottom: 10 },
            { top: 10, bottom: 20 },
            { top: 20, bottom: 80 },
          ],
        },
      ],
    }),
    input({
      settings,
      flows: [
        flow('c1', 'chapter', [block('text', 'p', 1, 1, 3, 0)], 'One'),
        { ...flow('c1-notes', 'endnotes', [block('text', 'p', 1, 2, 6, 0)], 'One'), opens: 'any' },
        flow('c2', 'chapter', [block('text', 'p', 2, 1, 3, 0)], 'Two'),
      ],
    }),
    input({ flows: [flow('c1', 'chapter', [block('text', 'pre', 1, 1, 1, 0, { lines: [{ top: 0, bottom: 80 }] })])] }),
  ]
}

describe('paginateBook', () => {
  test('fills greedily line by line', () => {
    const pages = paginateBook(input({ flows: [flow('c1', 'chapter', [block('text', 'p', 1, 1, 12, 0)], 'One')] })).pages
    expect(pages.map((page) => page.windows)).toEqual([[win('c1', 0, 50, 0)], [win('c1', 50, 100, 0)], [win('c1', 100, 120, 0)]])
    expect(pages.map((page) => page.number)).toEqual([1, 2, 3])
    expect(pages.map((page) => page.sequence)).toEqual(['body', 'body', 'body'])
    expect(pages[0]?.sectionOpening).toBe(true)
    expect(pages.every((page) => !('folio' in page))).toBe(true)
  })

  test('a footnote moves its reference line to the next page', () => {
    const paragraph = block('text', 'p', 1, 1, 8, 0, { footnoteRefs: [{ note: 'n1', line: 5 }] })
    const pages = paginateBook(input({ flows: [flow('c1', 'chapter', [paragraph])], notes: [note('n1', 3)] })).pages
    expect(pages[0]?.windows).toEqual([win('c1', 0, 50, 0)])
    expect(pages[0]?.notes).toEqual([])
    expect(pages[1]?.windows).toEqual([win('c1', 50, 60, 0)])
    expect(pages[1]?.notes).toEqual([{ id: 'n1', series: 'footnote', whole: true, start: 0, end: 3 }])
  })

  test('a note continues after keeping two lines with its reference', () => {
    const paragraph = block('text', 'p', 1, 1, 2, 0, { footnoteRefs: [{ note: 'n1', line: 1 }] })
    const pages = paginateBook(
      input({
        geometry: { textHeight: 50, notesGap: 10 },
        flows: [flow('c1', 'chapter', [paragraph])],
        notes: [note('n1', 6)],
      }),
    ).pages
    expect(pages[0]?.windows).toEqual([win('c1', 0, 20, 0)])
    expect(pages[0]?.notes).toEqual([{ id: 'n1', series: 'footnote', whole: false, start: 0, end: 2 }])
    expect(pages[1]?.notes).toEqual([{ id: 'n1', series: 'footnote', whole: false, start: 2, end: 6 }])
  })

  test('the reference line moves when two note lines do not fit', () => {
    const paragraph = block('text', 'p', 1, 1, 8, 0, { footnoteRefs: [{ note: 'n1', line: 5 }] })
    const pages = paginateBook(
      input({
        geometry: { textHeight: 100, notesGap: 10 },
        flows: [flow('c1', 'chapter', [paragraph])],
        notes: [note('n1', 2, 25)],
      }),
    ).pages
    expect(pages[0]?.windows).toEqual([win('c1', 0, 50, 0)])
    expect(pages[0]?.notes).toEqual([])
    expect(pages[1]?.windows[0]?.start).toBe(50)
    expect(pages[1]?.notes).toEqual([{ id: 'n1', series: 'footnote', whole: true, start: 0, end: 2 }])
  })

  test('a continued note that cannot place a line is refused by the referring block', () => {
    const paragraph = block('text', 'p', 1, 1, 2, 0, { footnoteRefs: [{ note: 'n1', line: 1 }] })
    const result = paginateBook(
      input({
        flows: [flow('c1', 'chapter', [paragraph])],
        notes: [
          {
            id: 'n1',
            series: 'footnote',
            lines: [
              { top: 0, bottom: 10 },
              { top: 10, bottom: 20 },
              { top: 20, bottom: 80 },
            ],
          },
        ],
      }),
    )
    expect(result.pages).toHaveLength(1)
    expect(result.pages[0]?.notes).toEqual([{ id: 'n1', series: 'footnote', whole: false, start: 0, end: 2 }])
    expect(result.refusals).toEqual([
      {
        tag: 'p',
        position: { chapter: 1, block: 1 },
        message:
          'The p at chapter 1 block 1 could not establish a fit for a note line in the text area; ' +
          'use a taller text area or a shorter note line to clear this refusal.',
      },
    ])
  })
  test('a heading keeps with the next block', () => {
    const heading = block('heading', 'h2', 1, 1, 1, 0, { keepWithNext: true })
    const paragraph = block('text', 'p', 1, 2, 5, 10)
    const previous = block('text', 'p', 1, 0, 4, -40)
    const pages = paginateBook(input({ flows: [flow('c1', 'chapter', [previous, heading, paragraph])] })).pages
    expect(pages[0]?.windows).toEqual([win('c1', -40, 0, 0)])
    expect(pages[1]?.windows[0]?.start).toBe(0)
    expect(pages[1]?.sectionOpening).toBe(false)
  })

  test('a keep rewind that would empty a page with continued notes leaves only the notes', () => {
    const pages = paginateBook(
      input({
        flows: [
          flow('c1', 'chapter', [
            block('text', 'p', 1, 1, 2, 0, { footnoteRefs: [{ note: 'n1', line: 1 }] }),
            block('heading', 'h2', 1, 2, 1, 20, { keepWithNext: true }),
            block('text', 'p', 1, 3, 4, 30, { orphans: 2, widows: 2 }),
          ]),
        ],
        notes: [note('n1', 4)],
      }),
    ).pages
    expect(pages[0]?.windows).toEqual([win('c1', 0, 20, 0)])
    expect(pages[0]?.notes).toEqual([{ id: 'n1', series: 'footnote', whole: false, start: 0, end: 2 }])
    expect(pages[1]?.windows).toEqual([])
    expect(pages[1]?.notes).toEqual([{ id: 'n1', series: 'footnote', whole: false, start: 2, end: 4 }])
    expect(pages[2]?.windows[0]?.start).toBe(20)
  })


  test('paginateScript evaluated in a fresh scope matches the imported function on every fixture', async () => {
    const run = await rebuilt()
    for (const sample of fixtures()) expect(run(sample)).toEqual(paginateBook(sample))
  })
})

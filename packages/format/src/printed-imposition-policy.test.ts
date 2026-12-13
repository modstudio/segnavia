import { describe, expect, test } from 'bun:test'
import { Imposition } from './imposition-schema.ts'
import { documentImposition, impositionPressRefusal, printedImpositionRefusal } from './printed-imposition-policy.ts'

const imposition = (changes: Record<string, unknown> = {}) =>
  Imposition.parse({ paper: 'a3', columns: 2, rows: 2, cell: { width: 120, height: 120 }, ...changes })

describe('printed imposition policy', () => {
  test('resolves one declared or call imposition and refuses both sources', () => {
    const declared = imposition()
    expect(documentImposition([{ imposition: declared }], undefined)).toBe(declared)
    expect(documentImposition([{}], declared)).toEqual(declared)
    expect(() => documentImposition([{ imposition: declared }], declared)).toThrow(
      "The Document already declares an imposition. Remove the render call's imposition, or the Document's.",
    )
  })

  test('accepts equal Document declarations and names conflicting inputs', () => {
    const first = imposition()
    const equal = imposition()
    expect(documentImposition([{ imposition: first }, { imposition: equal }], undefined)).toBe(first)
    expect(() => documentImposition([{ imposition: first }, {}, { imposition: imposition({ fill: 'repeat' }) }], undefined)).toThrow(
      'Document inputs 1 and 3 declare different impositions. Remove one Document imposition so every input uses one imposition.',
    )
  })

  test('returns a remedy when pages disagree on press geometry', () => {
    expect(impositionPressRefusal([{ print: { bleed: 3 } }, { print: { bleed: 0 } }])).toBe(
      'Page 2 has print.bleed 0 mm but page 1 has 3 mm. ' +
        "Set every page's print.bleed to one value, or print without imposition, to clear this refusal.",
    )
  })

  test('names the page and both sizes when a cell differs from its paper', () => {
    expect(
      printedImpositionRefusal(
        [{ print: { paper: { width: 120, height: 120, unit: 'mm' }, orientation: 'portrait' } }],
        imposition({ cell: { width: 100, height: 120 } }),
      ),
    ).toBe(
      "Page 1 is 120 mm × 120 mm but the imposition's cell is 100 mm × 120 mm. " +
        "Set the cell to the page's paper, or change the page's paper.",
    )
  })

  test('accepts matching papers and refuses a non-default fit', () => {
    const pages = [{ print: { paper: { width: 120, height: 120, unit: 'mm' as const }, orientation: 'portrait' as const } }]
    expect(printedImpositionRefusal(pages, imposition())).toBeUndefined()
    expect(printedImpositionRefusal(pages, imposition({ fit: 'cover' }))).toBe(
      'Printed pages do not accept imposition fit "cover"; remove fit or set it to "contain" to clear this refusal.',
    )
  })

  test('refuses a fold before comparing its panel-derived cell', () => {
    const fold = Imposition.parse({
      paper: { width: 300, height: 100, unit: 'mm' },
      orientation: 'landscape',
      cell: { height: 100 },
      fold: 'half',
    })
    expect(printedImpositionRefusal([{ print: { paper: 'a4', orientation: 'portrait' } }], fold)).toBe(
      'Printed pages do not accept a fold imposition; remove fold to clear this refusal.',
    )
  })

  test('reuses the mixed-geometry refusal before considering cell fit', () => {
    expect(
      printedImpositionRefusal(
        [{ print: { paper: 'letter', orientation: 'portrait' } }, { print: { paper: 'letter', orientation: 'landscape' } }],
        imposition(),
      ),
    ).toBe(
      'page 1 geometry 215.9mm by 279.4mm and page 2 geometry 279.4mm by 215.9mm cannot share one imposition; use the same page ' +
        'geometry, or print without imposition, to clear this refusal.',
    )
  })
})

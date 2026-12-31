import { describe, expect, test } from 'bun:test'
import { parseWordSpacing, StyleSheet, serializeWordSpacing } from './style-sheet.ts'

function refusal(input: unknown): string {
  const result = StyleSheet.safeParse(input)
  expect(result.success).toBe(false)
  return result.success ? '' : result.error.toString()
}

describe('StyleSheet', () => {
  test('restricts character rules to paragraphs and requires exactly one valid boundary', () => {
    for (const rule of [
      { style: 'lead', words: 0 },
      { style: 'lead', words: 1.5 },
      { style: 'lead', through: '' },
      { style: 'lead', words: 1, through: ':' },
      { style: 'Bad', words: 1 },
    ]) {
      expect(refusal({ textStyles: { body: { kind: 'paragraph', nestedStyles: [rule] } } })).toContain('nestedStyles')
    }
    for (const setting of [{ digitStyle: 'lead' }, { nestedStyles: [{ style: 'lead', words: 1 }] }]) {
      expect(refusal({ textStyles: { body: { kind: 'character', ...setting } } })).toContain('change kind to paragraph')
    }
  })

  test('refuses unknown keys at every style-owned level', () => {
    for (const input of [{ stray: true }, { tokens: { stray: true } }, { textStyles: { body: { kind: 'paragraph', stray: true } } }]) {
      const styleMessage = refusal(input)
      expect(styleMessage).toContain('stray')
    }
  })

  test('enforces names on keyed sections, basedOn and token references', () => {
    expect(refusal({ tokens: { colors: { Bad: '#fff' } } })).toMatch(/"tokens"[\s\S]*"colors"[\s\S]*"Bad"/)
    expect(refusal({ textStyles: { body: { kind: 'paragraph', basedOn: 'Bad' } } })).toMatch(/"textStyles"[\s\S]*"body"[\s\S]*"basedOn"/)
    expect(refusal({ textStyles: { body: { kind: 'paragraph', color: { token: 'Bad' } } } })).toMatch(
      /"textStyles"[\s\S]*"body"[\s\S]*"color"[\s\S]*"token"/,
    )
  })

  test('uses the property table to refuse paragraph properties on character styles', () => {
    const message = refusal({ textStyles: { emphasis: { kind: 'character', spaceBefore: { value: 2, unit: 'pt' } } } })
    expect(message).toMatch(/"textStyles"[\s\S]*"emphasis"[\s\S]*"spaceBefore"/)
    expect(message).toContain('remove spaceBefore or change kind to paragraph to clear this refusal')
  })

  test('treats an explicitly undefined optional property as absent', () => {
    expect(StyleSheet.safeParse({ textStyles: { emphasis: { kind: 'character', hyphenate: undefined } } }).success).toBe(true)
  })

  test('accepts paragraph composition settings and refuses malformed values with their style paths', () => {
    expect(
      StyleSheet.safeParse({
        textStyles: {
          body: {
            kind: 'paragraph',
            composer: 'single-line',
            wordSpacing: { minimum: 0.29, desired: 80.15, maximum: 120 },
            hyphenate: false,
          },
        },
      }).success,
    ).toBe(true)

    for (const [property, value] of [
      ['textAlignLast', 'left'],
      ['composer', 'unknown'],
      ['wordSpacing', { minimum: 101, desired: 100, maximum: 120 }],
      ['wordSpacing', { minimum: -1, desired: 100, maximum: 120 }],
      ['wordSpacing', { minimum: 80, desired: Number.POSITIVE_INFINITY, maximum: 120 }],
      ['wordSpacing', { minimum: 80, desired: 100.001, maximum: 120 }],
      ['wordSpacing', { minimum: 80, desired: 100, maximum: 1000.01 }],
      ['hyphenate', 'true'],
    ] as const) {
      const message = refusal({ textStyles: { body: { kind: 'paragraph', [property]: value } } })
      expect(message).toMatch(new RegExp(`"textStyles"[\\s\\S]*"body"[\\s\\S]*"${property}"`))
    }

    for (const property of ['textAlignLast', 'composer', 'wordSpacing', 'hyphenate'] as const) {
      const values = {
        textAlignLast: 'center',
        composer: 'paragraph',
        wordSpacing: { minimum: 80, desired: 100, maximum: 133 },
        hyphenate: true,
      }
      const message = refusal({ textStyles: { emphasis: { kind: 'character', [property]: values[property] } } })
      expect(message).toMatch(new RegExp(`"emphasis"[\\s\\S]*"${property}"`))
      expect(message).toContain(`remove ${property} or change kind to paragraph to clear this refusal`)
    }
  })

  test('round trips word spacing at the supported bounds with one shared grammar', () => {
    for (const spacing of [
      { minimum: 0, desired: 0, maximum: 0 },
      { minimum: 0.29, desired: 80.15, maximum: 133 },
      { minimum: 0.01, desired: 100.25, maximum: 1000 },
    ]) {
      expect(parseWordSpacing(serializeWordSpacing(spacing))).toEqual(spacing)
    }
  })

  test('accepts page geometry columns and refuses duplicate motif keys', () => {
    expect(
      StyleSheet.safeParse({
        pageGeometries: {
          main: {
            paper: 'a4',
            orientation: 'portrait',
            margin: { blockStart: 10, blockEnd: 10, inlineStart: 12, inlineEnd: 12 },
            columns: { count: 2, gap: 4 },
          },
        },
      }).success,
    ).toBe(true)
    const motif = { key: 'folio', revision: '1', label: 'Folio', fields: [], versions: [{ lang: 'en', html: '<span>1</span>' }] }
    const message = refusal({ motifs: [motif, motif] })
    expect(message).toMatch(/"motifs"[\s\S]*1[\s\S]*"key"/)
    expect(message).toContain('give every motif a unique key to clear this refusal')
  })

  test('refuses invalid font faces through the style sheet with the font and face index', () => {
    for (const face of [{ future: true }, { unicodeRange: 'Hebrew' }, { weight: 1001 }]) {
      expect(refusal({ fonts: { body: { faces: [face] } } })).toMatch(/"fonts"[\s\S]*"body"[\s\S]*"faces"[\s\S]*0/)
    }
    const duplicate = refusal({ fonts: { body: { faces: [{ weight: 400 }, { weight: 400, style: 'normal' }] } } })
    expect(duplicate).toMatch(/"fonts"[\s\S]*"body"[\s\S]*"faces"[\s\S]*1/)
    expect(duplicate).toContain('duplicates face 0')
  })
})

test('refuses invalid box settings and character box widths', () => {
  for (const fields of [
    { shading: 'gray' },
    { padding: 4 },
    { boxWidth: 'page' },
    { border: { color: '#ddd' } },
    { border: { color: '#ddd', width: { value: 1, unit: 'pt' }, extra: true } },
  ]) {
    refusal({ textStyles: { body: { kind: 'paragraph', ...fields } } })
  }
  expect(refusal({ textStyles: { mark: { kind: 'character', boxWidth: 'column' } } })).toContain('boxWidth')
})

test('only paragraph styles accept rules and leading markers', () => {
  const rule = { width: { value: 1, unit: 'pt' }, color: '#234' }
  const decorations = { marker: { src: 'flag.png', alt: 'Flag' }, ruleAbove: rule, ruleBelow: rule }
  expect(StyleSheet.parse({ textStyles: { body: { kind: 'paragraph', ...decorations } } }).textStyles?.['body']).toMatchObject(decorations)
  for (const key of Object.keys(decorations)) {
    expect(refusal({ textStyles: { body: { kind: 'character', ...decorations } } })).toContain(`${key} is not allowed`)
  }
  expect(refusal({ textStyles: { body: { kind: 'paragraph', ruleBelow: { ...rule, offset: { value: -1, unit: 'pt' } } } } })).toContain(
    'rule sizes cannot be negative',
  )
})

test('restricts capitalization to the supported text style values', () => {
  for (const kind of ['paragraph', 'character']) {
    expect(refusal({ textStyles: { body: { kind, textTransform: 'lowercase' } } })).toContain('textTransform')
    expect(refusal({ textStyles: { body: { kind, fontVariantCaps: 'all-small-caps' } } })).toContain('fontVariantCaps')
  }
})

test('keepLastWords accepts only paragraph counts from two through five', () => {
  for (const [keepLastWords, valid] of [
    [1, false],
    [2, true],
    [2.5, false],
    [3, true],
    [4, true],
    [5, true],
    [6, false],
    ['2', false],
  ] as const) {
    const body = { kind: 'paragraph', keepLastWords }
    expect(StyleSheet.safeParse({ textStyles: { body } }).success).toBe(valid)
    expect(StyleSheet.safeParse({ textStyles: { body: { ...body, kind: 'character' } } }).success).toBe(false)
  }
})

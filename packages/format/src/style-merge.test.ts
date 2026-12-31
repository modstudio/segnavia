import { describe, expect, test } from 'bun:test'
import { mergeStyleSheets } from './style-merge.ts'
import { StyleSheet } from './style-sheet.ts'

const sheet = (value: unknown) => StyleSheet.parse(value)

test('pieceGap accepts only nonnegative paragraph lengths, including resolved tokens', () => {
  const paragraph = { kind: 'paragraph', pieceGap: { value: -1, unit: 'em' } }
  expect(StyleSheet.safeParse({ textStyles: { verse: paragraph } }).success).toBe(false)
  const character = { kind: 'character', pieceGap: { value: 1, unit: 'em' } }
  expect(StyleSheet.safeParse({ textStyles: { verse: character } }).success).toBe(false)
  const document = sheet({
    tokens: { dimensions: { gap: paragraph.pieceGap } },
    textStyles: { verse: { kind: 'paragraph', pieceGap: { token: 'gap' } } },
  })
  expect(mergeStyleSheets(undefined, document)).toHaveProperty('refusal', expect.stringContaining('verse.pieceGap'))
})

test('resolves character rules against the merged styles and refuses unknown and paragraph targets', () => {
  const brand = sheet({ textStyles: { lead: { kind: 'character' }, body: { kind: 'paragraph', digitStyle: 'lead' } } })
  const document = sheet({ textStyles: { intro: { kind: 'paragraph', nestedStyles: [{ style: 'lead', through: ':' }] } } })
  expect(mergeStyleSheets(brand, document).ok).toBe(true)
  const missing = mergeStyleSheets(undefined, document)
  const wrongKind = mergeStyleSheets(brand, sheet({ textStyles: { lead: { kind: 'paragraph' } } }))
  expect(missing).toHaveProperty('refusal', expect.stringContaining('intro.nestedStyles.0.style'))
  expect(wrongKind).toHaveProperty('refusal', expect.stringContaining('body.digitStyle'))
})

const chainedTextStyle = (index: number) => ({
  kind: 'paragraph' as const,
  ...(index < 9 ? { basedOn: `s${String(index + 1)}` } : {}),
})

function mergedSheet(result: ReturnType<typeof mergeStyleSheets>) {
  expect(result.ok).toBe(true)
  if (!result.ok) throw new Error('expected the style sheets to merge')
  return result.sheet
}

function refusal(brand: unknown, document: unknown): string {
  const result = mergeStyleSheets(sheet(brand), sheet(document))
  expect(result.ok).toBe(false)
  return result.ok ? '' : result.refusal
}

describe('mergeStyleSheets', () => {
  test('replaces a brand logo as one value', () => {
    const result = mergeStyleSheets(
      sheet({
        logo: { src: 'https://brand.example/logo.svg', alt: 'Brand', versions: { mono: { src: 'https://brand.example/mono.svg' } } },
      }),
      sheet({ logo: { src: 'data:image/png;base64,AAAA', alt: 'Document' } }),
    )
    expect(result).toMatchObject({ ok: true, sheet: { logo: { src: 'data:image/png;base64,AAAA', alt: 'Document' } } })
    expect(mergedSheet(result).logo?.versions).toBeUndefined()
  })

  test('replaces keyed values whole, preserves origins and unions fonts', () => {
    const result = mergeStyleSheets(
      sheet({
        tokens: { colors: { ink: '#111111', paper: '#ffffff' } },
        textStyles: { body: { kind: 'paragraph', color: '#111111', fontStyle: 'italic' } },
        fonts: { serif: { faces: [{}] }, held: { local: 'Held', fallback: 'serif' } },
        css: '.brand{color:red}',
      }),
      sheet({
        tokens: { colors: { ink: '#222222' } },
        textStyles: { body: { kind: 'paragraph', fontWeight: 700 } },
        fonts: { held: { local: 'Held', fallback: 'serif' }, sans: { faces: [{ weight: 700 }] } },
        css: '.author{color:blue}',
      }),
    )
    expect(result).toMatchObject({
      ok: true,
      sheet: {
        tokens: { colors: { ink: { origin: 'document', value: '#222222' }, paper: { origin: 'brand', value: '#ffffff' } } },
        textStyles: { body: { origin: 'document', value: { fontWeight: 700 } } },
        fonts: { serif: { faces: [{}] }, held: { local: 'Held', fallback: 'serif' }, sans: { faces: [{ weight: 700 }] } },
        css: { brand: '.brand{color:red}', document: '.author{color:blue}' },
      },
    })
    expect(mergedSheet(result).textStyles['body']?.value).not.toHaveProperty('color')
  })

  test('refuses unknown and cross-kind basedOn with paths and remedies', () => {
    expect(refusal({}, { textStyles: { body: { kind: 'paragraph', basedOn: 'missing' } } })).toMatch(
      /textStyles\.body\.basedOn.*unknown.*add that text style or remove basedOn.*clear this refusal/,
    )
    expect(
      refusal({ textStyles: { emphasis: { kind: 'character' } } }, { textStyles: { body: { kind: 'paragraph', basedOn: 'emphasis' } } }),
    ).toMatch(/textStyles\.body\.basedOn.*character style, not a paragraph style.*same kind.*clear this refusal/)
  })

  test('refuses cycles and chains deeper than eight', () => {
    expect(refusal({}, { textStyles: { a: { kind: 'paragraph', basedOn: 'b' }, b: { kind: 'paragraph', basedOn: 'a' } } })).toMatch(
      /textStyles\.a\.basedOn.*cycle a -> b -> a.*remove a basedOn link.*clear this refusal/,
    )

    const textStyles = Object.fromEntries(Array.from({ length: 10 }, (_, index) => [`s${String(index)}`, chainedTextStyle(index)]))
    expect(refusal({}, { textStyles })).toMatch(/textStyles\.s0\.basedOn.*deeper than 8.*at most 8 links.*clear this refusal/)
  })

  test('refuses a token named like an inherited object member', () => {
    const document = { textStyles: { body: { kind: 'paragraph', color: { token: 'constructor' } } } }
    expect(refusal({}, document)).toContain('"constructor" is unknown in tokens.colors')
  })

  test('refuses a token missing from the property-specific group', () => {
    expect(
      refusal(
        { tokens: { dimensions: { ink: { value: 1, unit: 'pt' } } } },
        { textStyles: { body: { kind: 'paragraph', color: { token: 'ink' } } } },
      ),
    ).toMatch(
      /textStyles\.body\.color\.token.*unknown in tokens\.colors.*add tokens\.colors\.ink or use a literal value.*clear this refusal/,
    )
  })
})

test('checks each nested border token in its own group', () => {
  const border = { color: '#123', width: { value: 1, unit: 'pt' } }
  for (const key of ['color', 'width', 'radius']) {
    const message = refusal(
      {},
      {
        textStyles: { mark: { kind: 'character', border: { ...border, [key]: { token: 'missing' } } } },
      },
    )
    expect(message).toContain(`textStyles.mark.border.${key}.token`)
  }
})

test('refuses a negative box size given literally or through a token', () => {
  const literal = { textStyles: { held: { kind: 'paragraph', padding: { value: -1, unit: 'pt' } } } }
  expect(StyleSheet.safeParse(literal).success).toBe(false)
  const sheet = StyleSheet.parse({
    tokens: { dimensions: { under: { value: -1, unit: 'pt' } } },
    textStyles: { held: { kind: 'paragraph', border: { color: '#111', width: { token: 'under' } } } },
  })
  const merged = mergeStyleSheets(undefined, sheet)
  expect(merged.ok).toBe(false)
  expect(JSON.stringify(merged)).toContain('border.width.token')
})

test('validates padding named per side as it does one size', () => {
  const under = { value: -1, unit: 'pt' }
  const held = (padding: unknown) => ({ textStyles: { held: { kind: 'paragraph', padding } } })
  expect(StyleSheet.safeParse(held({ blockStart: under })).success).toBe(false)
  expect(StyleSheet.safeParse(held({ top: { value: 1, unit: 'pt' } })).success).toBe(false)
  for (const tokens of [{ under }, {}]) {
    const sheet = StyleSheet.parse({ tokens: { dimensions: tokens }, ...held({ inlineStart: { token: 'under' } }) })
    expect(JSON.stringify(mergeStyleSheets(undefined, sheet))).toContain('padding.inlineStart.token')
  }
})

test('checks paragraph rule colors against the merged token table', () => {
  const document = { textStyles: { body: { kind: 'paragraph', ruleAbove: { width: { value: 1, unit: 'pt' }, color: { token: 'ink' } } } } }
  expect(refusal({}, document)).toContain('textStyles.body.ruleAbove.color.token')
  expect(mergeStyleSheets(sheet({ tokens: { colors: { ink: '#123' } } }), sheet(document)).ok).toBe(true)
})

describe('color pairs', () => {
  const inkOnPaper = { text: 'ink', background: 'paper' }
  const paperOnInk = { text: 'paper', background: 'ink' }
  const brand = { tokens: { colors: { ink: '#000000', paper: '#ffffff' }, colorPairs: [inkOnPaper] } }

  test('merges the brand pairs then the document pairs, keeping a repeat once', () => {
    const merged = mergedSheet(mergeStyleSheets(sheet(brand), sheet({ tokens: { colorPairs: [paperOnInk, inkOnPaper, paperOnInk] } })))
    expect(merged.tokens.colorPairs).toEqual([
      { origin: 'brand', value: inkOnPaper },
      { origin: 'document', value: paperOnInk },
    ])
    expect(mergedSheet(mergeStyleSheets(undefined, sheet({}))).tokens).not.toHaveProperty('colorPairs')
  })

  test('lets a document pair its own color with a brand color', () => {
    const document = { tokens: { colors: { gold: '#c49d63' }, colorPairs: [{ text: 'ink', background: 'gold' }] } }
    expect(mergeStyleSheets(sheet(brand), sheet(document)).ok).toBe(true)
  })

  test.each(['nope', 'constructor'])('refuses the unknown color %s at the index its author wrote', (name) => {
    expect(refusal(brand, { tokens: { colorPairs: [inkOnPaper, { text: 'ink', background: name }] } })).toBe(
      `tokens.colorPairs.1.background could not be resolved: "${name}", named by the document, is unknown in tokens.colors; ` +
        `add tokens.colors.${name} or remove the pair to clear this refusal`,
    )
    expect(refusal({ tokens: { colorPairs: [{ text: name, background: name }] } }, {})).toContain(
      `tokens.colorPairs.0.text could not be resolved: "${name}", named by the brand,`,
    )
  })
})

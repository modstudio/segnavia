import { describe, expect, test } from 'bun:test'
import { StyleSheet } from '@segnavia/format'
import { textBlockSelector } from './book/dom.ts'
import { readCompositionStyle } from './composition-style.ts'
import { baseLayerCss, compileStyleSheet } from './style-compile.ts'

const sheet = (value: unknown) => StyleSheet.parse(value)

function compiled(brand: unknown, document: unknown): string[] {
  const result = compileStyleSheet({ brand: sheet(brand), document: sheet(document) })
  expect(result.ok).toBe(true)
  return result.ok ? result.sheets : []
}

describe('compileStyleSheet', () => {
  test('resolves inherited piece gaps through dimension tokens', () => {
    const sheets = compiled(
      { textStyles: { base: { kind: 'paragraph', pieceGap: { value: 2, unit: 'em' } } } },
      {
        tokens: { dimensions: { gap: { value: 3, unit: 'mm' } } },
        textStyles: {
          verse: { kind: 'paragraph', basedOn: 'base' },
          poem: { kind: 'paragraph', pieceGap: { token: 'gap' } },
        },
      },
    )
    expect(sheets[1]).toContain('.segnavia-style-verse{--segnavia-piece-gap:2em}')
    expect(sheets[1]).toContain('.segnavia-style-poem{--segnavia-piece-gap:var(--segnavia-size-gap)}')
  })

  test('inherits and overrides last-line alignment across style sheets', () => {
    const sheets = compiled(
      { textStyles: { base: { kind: 'paragraph', textAlign: 'justify', textAlignLast: 'center' } } },
      {
        textStyles: {
          body: { kind: 'paragraph', basedOn: 'base' },
          end: { kind: 'paragraph', basedOn: 'base', textAlignLast: 'end' },
        },
      },
    )
    expect(sheets[1]).toContain('.segnavia-style-body{text-align:justify;text-align-last:center}')
    expect(sheets[1]).toContain('.segnavia-style-end{text-align:justify;text-align-last:end}')
  })

  test('wraps base CSS with the compiler-owned layer name', () => {
    expect(baseLayerCss('.base{color:red}')).toBe('@layer segnavia.base{.base{color:red}}')
  })

  test('writes no CSS for color pairs', () => {
    const tokens = { colors: { ink: '#123456', paper: '#ffffff' } }
    const colorPairs = [{ text: 'ink', background: 'paper' }]
    expect(compiled({ tokens: { ...tokens, colorPairs } }, { tokens: { colorPairs } })).toEqual(compiled({ tokens }, { tokens: {} }))
  })

  test('orders layers, emits origin tokens and flattens styles with logical properties', () => {
    const sheets = compiled(
      {
        tokens: {
          colors: { ink: '#123456' },
          dimensions: { leading: { value: 14, unit: 'pt' } },
          fontFamilies: { body: ['Noto Serif', 'serif'] },
        },
        textStyles: {
          base: { kind: 'paragraph', color: { token: 'ink' }, fontFamily: { token: 'body' }, spaceBefore: { value: 3, unit: 'mm' } },
        },
      },
      {
        tokens: { dimensions: { body: { value: 11, unit: 'pt' } } },
        textStyles: { body: { kind: 'paragraph', basedOn: 'base', fontSize: { token: 'body' }, textAlign: 'start' } },
      },
    )
    expect(sheets).toHaveLength(2)
    expect(sheets[0]?.startsWith('@layer segnavia.base, segnavia.brand, segnavia.document, segnavia.author;')).toBe(true)
    expect(sheets[0]).toContain(
      ':root{--segnavia-color-ink:#123456;--segnavia-size-leading:14pt;--segnavia-family-body:"Noto Serif",serif}',
    )
    expect(sheets[0]).toContain(
      '.segnavia-style-base{font-family:var(--segnavia-family-body);color:var(--segnavia-color-ink);margin-block-start:3mm}',
    )
    expect(sheets[1]).toBe(
      '@layer segnavia.document{:root{--segnavia-size-body:11pt}.segnavia-style-body{font-family:var(--segnavia-family-body);font-size:var(--segnavia-size-body);color:var(--segnavia-color-ink);text-align:start;margin-block-start:3mm}}',
    )
  })

  test('does not leak a replaced brand property into the compiled document class', () => {
    const sheets = compiled(
      { textStyles: { body: { kind: 'paragraph', color: '#111111', fontStyle: 'italic' } } },
      { textStyles: { body: { kind: 'paragraph', fontWeight: 700 } } },
    )
    expect(sheets[1]).toBe('@layer segnavia.document{.segnavia-style-body{font-weight:700}}')
    expect(sheets.join('')).not.toContain('color:#111111')
    expect(sheets.join('')).not.toContain('font-style:italic')
  })

  test('compiles and reads paragraph composition settings without changing unset styles', () => {
    const sheets = compiled(
      {},
      {
        textStyles: {
          plain: { kind: 'paragraph', color: '#111111' },
          body: {
            kind: 'paragraph',
            composer: 'single-line',
            wordSpacing: { minimum: 85, desired: 100, maximum: 120 },
            hyphenate: false,
          },
        },
      },
    )
    expect(sheets[1]).toContain('.segnavia-style-plain{color:#111111}')
    expect(sheets[1]).toContain(
      '.segnavia-style-body{--segnavia-composer:single-line;--segnavia-word-spacing:85% 100% 120%;--segnavia-hyphenate:false}',
    )

    const declarations = new Map([
      ['--segnavia-composer', 'single-line'],
      ['--segnavia-word-spacing', '85% 100% 120%'],
      ['--segnavia-hyphenate', 'false'],
    ])
    expect(readCompositionStyle({ getPropertyValue: (name) => declarations.get(name) ?? '' })).toEqual({
      composer: 'single-line',
      wordSpacing: { minimum: 85, desired: 100, maximum: 120 },
      hyphenate: false,
    })
    expect(readCompositionStyle({ getPropertyValue: () => 'malformed' })).toEqual({})
  })

  test('sanitizes free css before keeping author layers nested and escapes style termination', () => {
    const sheets = compiled(
      { css: '@import "https://example.test/brand.css";.brand{background:url(https://example.test/a.png);color:red}' },
      { css: '@layer x{.x{color:blue}}.end{content:"</style><script>bad</script>"}' },
    )
    expect(sheets[1]).toBe('@layer segnavia.brand{.brand{color:red}}')
    expect(sheets[3]).toContain('@layer segnavia.author{@layer x{.x{color:blue}}')
    expect(sheets[3]).toContain('content:"\\3c /style>\\3c script>bad\\3c /script>"')
    expect(sheets.join('')).not.toContain('@import')
    expect(sheets.join('')).not.toContain('url(')
    expect(sheets.join('')).not.toContain('</style>')
  })

  test('keeps unmatched closing braces in document and brand css inside their layers', () => {
    const freeCss = 'a{color:blue} } body{color:red}'
    const documentSheets = compiled({}, { css: freeCss })
    const brandSheets = compiled({ css: freeCss }, {})

    expect(documentSheets).toEqual([
      '@layer segnavia.base, segnavia.brand, segnavia.document, segnavia.author;@layer segnavia.base{}@layer segnavia.brand{}',
      '@layer segnavia.document{}',
      '@layer segnavia.author{a{color:blue}  body{color:red}}',
    ])
    expect(brandSheets).toEqual([
      '@layer segnavia.base, segnavia.brand, segnavia.document, segnavia.author;@layer segnavia.base{}@layer segnavia.brand{}',
      '@layer segnavia.brand{a{color:blue}  body{color:red}}',
      '@layer segnavia.document{}',
    ])
  })

  test('closes an unfinished free css block inside its layer', () => {
    const sheets = compiled({}, { css: 'a{color:blue' })

    expect(sheets[2]).toBe('@layer segnavia.author{a{color:blue}}')
  })

  test('keeps a closing brace inside a free css string while dropping an unmatched brace', () => {
    const sheets = compiled({}, { css: 'a::after{content:"}"} } body{color:red}' })

    expect(sheets[2]).toBe('@layer segnavia.author{a::after{content:"}"}  body{color:red}}')
  })

  test('escapes newlines in quoted font family names', () => {
    const sheets = compiled({}, { tokens: { fontFamilies: { x: ['A B\n}} body{color:red}'] } } })

    expect(sheets[1]).toContain('--segnavia-family-x:"A B\\a }} body{color:red}"')
    expect(sheets.join('')).not.toContain('\n')
  })

  test('keeps unfinished free css in its own sheet', () => {
    const unfinishedCss = ['a{content:"x', 'a{content:"x\\', 'a{color:red} /* open', 'a{b:calc(1px']
    const document = { textStyles: { body: { kind: 'paragraph', color: '#000000' } } }
    const typedDocumentSheet = '@layer segnavia.document{.segnavia-style-body{color:#000000}}'

    for (const css of unfinishedCss) {
      const brandSheets = compiled({ css }, document)
      const documentSheets = compiled({}, { ...document, css })

      expect(brandSheets).toHaveLength(3)
      expect(brandSheets[1]).toStartWith('@layer segnavia.brand{')
      expect(brandSheets[2]).toBe(typedDocumentSheet)
      expect(documentSheets).toHaveLength(3)
      expect(documentSheets[1]).toBe(typedDocumentSheet)
      expect(documentSheets[2]).toStartWith('@layer segnavia.author{')
    }
  })

  test('orders typed and free css sheets and omits empty free css sheets', () => {
    const withFreeCss = compileStyleSheet({
      brand: sheet({ textStyles: { brand: { kind: 'character', color: '#111111' } }, css: '.brand{color:red}' }),
      document: sheet({ textStyles: { document: { kind: 'paragraph', color: '#222222' } }, css: '.author{color:blue}' }),
      baseCss: ':where(main){display:block}',
    })
    expect(withFreeCss.ok).toBe(true)
    if (!withFreeCss.ok) return
    expect(withFreeCss.sheets).toEqual([
      '@layer segnavia.base, segnavia.brand, segnavia.document, segnavia.author;@layer segnavia.base{:where(main){display:block}}@layer segnavia.brand{.segnavia-style-brand{color:#111111}}',
      '@layer segnavia.brand{.brand{color:red}}',
      '@layer segnavia.document{.segnavia-style-document{color:#222222}}',
      '@layer segnavia.author{.author{color:blue}}',
    ])

    expect(compiled({}, {})).toEqual([
      '@layer segnavia.base, segnavia.brand, segnavia.document, segnavia.author;@layer segnavia.base{}@layer segnavia.brand{}',
      '@layer segnavia.document{}',
    ])
    expect(compiled({ css: '' }, { css: '' })).toHaveLength(2)
  })

  test('returns merged geometries, motifs and font declarations', () => {
    const motif = { key: 'folio', revision: '1', label: 'Folio', fields: [], versions: [{ lang: 'en', html: '1' }] }
    const result = compileStyleSheet({
      brand: sheet({ motifs: [motif], fonts: { serif: { faces: [{}] } } }),
      document: sheet({
        pageGeometries: {
          main: { paper: 'a4', orientation: 'portrait', margin: { blockStart: 1, blockEnd: 1, inlineStart: 1, inlineEnd: 1 } },
        },
        fonts: { held: { local: 'Held', fallback: 'serif' } },
      }),
    })
    expect(result).toMatchObject({
      ok: true,
      geometries: { main: { paper: 'a4' } },
      motifs: [{ key: 'folio' }],
      fonts: { serif: { faces: [{}] }, held: { local: 'Held', fallback: 'serif' } },
    })
  })
})

test('lowers inherited boxes and both widths with logical alignment', () => {
  const css = compiled(
    {},
    {
      tokens: { colors: { ink: '#555' }, dimensions: { edge: { value: 2, unit: 'pt' } } },
      textStyles: {
        base: {
          kind: 'paragraph',
          boxWidth: 'column',
          shading: { token: 'ink' },
          border: { color: '#123', width: { token: 'edge' }, radius: { value: 4, unit: 'px' } },
        },
        short: { kind: 'paragraph', basedOn: 'base', boxWidth: 'text', textAlign: 'end' },
        mark: { kind: 'character', padding: { value: 1, unit: 'em' }, shading: '#ddd' },
      },
    },
  ).join('')
  for (const name of ['base', 'short']) {
    const paint = css.split(`.segnavia-style-${name}{`)[1]?.split('}')[0]
    expect(paint).toContain('background-color:var(--segnavia-color-ink);border:var(--segnavia-size-edge) solid #123')
    expect(paint).toContain('border-end-end-radius:4px')
    expect(paint).not.toContain('inline-size:')
  }
  expect(css).toContain(`.segnavia-style-base${textBlockSelector}{inline-size:auto}`)
  expect(css).toContain(
    `.segnavia-style-short${textBlockSelector}{inline-size:fit-content;max-inline-size:100%;box-sizing:border-box;` +
      'margin-inline-start:auto;margin-inline-end:0}',
  )
  expect(css).not.toContain('margin-block-start:0')
  expect(css).not.toContain('margin-block-end:0')
  expect(css).toContain('.segnavia-style-mark{background-color:#ddd;padding:1em}')
  expect(css).toContain('border-block-end-width:0;border-end-start-radius:0;border-end-end-radius:0;padding-block-end:0')
  expect(css).toContain('border-block-start-width:0;border-start-start-radius:0;border-start-end-radius:0;padding-block-start:0')
})

test('removes joined edges after the brand and document styles that draw them', () => {
  const boxed = { kind: 'paragraph', border: { color: '#111', width: { value: 1, unit: 'pt' } } }
  const css = compiled({ textStyles: { held: boxed } }, { textStyles: { own: boxed } }).join('')
  const edges = css.indexOf('[data-segnavia-box-start]{border-block-start-width:0')
  expect(edges).toBeGreaterThan(css.indexOf('.segnavia-style-held{'))
  expect(edges).toBeGreaterThan(css.indexOf('.segnavia-style-own{'))
})

test('lowers padding named per side, with a token and a side left out', () => {
  const css = compiled(
    {},
    {
      tokens: { dimensions: { edge: { value: 2, unit: 'pt' } } },
      textStyles: {
        boxed: { kind: 'paragraph', padding: { blockStart: { token: 'edge' }, inlineEnd: { value: 3, unit: 'pt' } } },
      },
    },
  ).join('')
  expect(css).toContain(
    '.segnavia-style-boxed{padding-block-start:var(--segnavia-size-edge);padding-block-end:0pt;' +
      'padding-inline-start:0pt;padding-inline-end:3pt}',
  )
})

test('a joined run draws both rules and extends the closing box across the gap', () => {
  const rule = { width: { value: 1, unit: 'pt' }, color: { token: 'ink' }, offset: { value: 2, unit: 'mm' } }
  const css = compiled(
    { tokens: { colors: { ink: '#123' } }, textStyles: { base: { kind: 'paragraph', ruleAbove: rule, shading: '#eee' } } },
    { textStyles: { body: { kind: 'paragraph', basedOn: 'base', ruleBelow: rule } } },
  ).join('')
  const selector = '.segnavia-style-body[data-segnavia-paragraph-rules]'
  const display = 'content:"";display:block;pointer-events:none'
  const border = '1pt solid var(--segnavia-color-ink)!important'
  expect(css).toContain(`${selector}::before{${display};border-block-start:${border};padding-block-start:2mm!important`)
  expect(css).toContain(`${selector}::after{${display};border-block-end:${border};padding-block-end:2mm!important`)
  expect(css).toContain(
    `${selector}[data-segnavia-box-end]::after{${display};border-block-start:${border};margin-block-start:2mm!important`,
  )
  expect(css).toContain('margin-block-end:calc(-1 * var(--segnavia-box-gap,0px));background-color:inherit;border-inline:inherit')
})

test('inherits capitalization across sheets and resets each property independently', () => {
  const sheets = compiled(
    { textStyles: { base: { kind: 'paragraph', textTransform: 'uppercase', fontVariantCaps: 'small-caps' } } },
    {
      textStyles: {
        body: { kind: 'paragraph', basedOn: 'base', fontVariantCaps: 'normal' },
        accent: { kind: 'character', textTransform: 'none', fontVariantCaps: 'small-caps' },
      },
    },
  )
  expect(sheets[1]).toContain('.segnavia-style-body{text-transform:uppercase;font-variant-caps:normal}')
  expect(sheets[1]).toContain('.segnavia-style-accent{text-transform:none;font-variant-caps:small-caps}')
})

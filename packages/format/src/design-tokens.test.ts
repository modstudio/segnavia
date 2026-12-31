import { describe, expect, test } from 'bun:test'
import { exportDesignTokens, importBrandLogo, importDesignTokens } from './design-tokens.ts'

describe('W3C design-token exchange', () => {
  test('round-trips a brand logo through the Segnavia root extension', () => {
    const logo = {
      src: 'https://assets.example/logo.svg',
      alt: 'House',
      versions: { reversed: { src: 'data:image/svg+xml,%3Csvg/%3E', alt: 'House reversed' } },
    }
    const exported = exportDesignTokens({}, { logo })
    expect(exported).toMatchObject({ $extensions: { 'org.segnavia': { logo } } })
    expect(importBrandLogo(exported)).toEqual(logo)
  })

  test('omits and imports an absent logo independently of tokens', () => {
    const exported = exportDesignTokens({})
    expect(exported).not.toHaveProperty('$extensions')
    expect(importBrandLogo(exported)).toBeUndefined()
    expect(importDesignTokens(exported)).toEqual({ colors: {}, dimensions: {}, fontFamilies: {} })
  })

  test('carries color pairs beside the logo and alone', () => {
    const logo = { src: 'https://assets.example/logo.svg', alt: 'House' }
    const tokens = {
      colors: { ink: '#112233', paper: '#ffffff' },
      dimensions: {},
      fontFamilies: {},
      colorPairs: [{ text: 'ink', background: 'paper' }],
    }
    const together = exportDesignTokens(tokens, { logo })
    expect(importDesignTokens(together)).toEqual(tokens)
    expect(importBrandLogo(together)).toEqual(logo)
    const alone = exportDesignTokens(tokens)
    expect(importDesignTokens(alone)).toEqual(tokens)
    expect(importBrandLogo(alone)).toBeUndefined()
  })

  test('leaves the export without pairs unchanged', () => {
    const plain = {
      color: { $type: 'color', ink: { $value: { colorSpace: 'srgb', components: [0, 0, 0], hex: '#000000' } } },
      dimension: { $type: 'dimension' },
      fontFamily: { $type: 'fontFamily' },
    }
    expect(exportDesignTokens({ colors: { ink: '#000' } })).toEqual(plain)
    expect(exportDesignTokens({ colors: { ink: '#000' }, colorPairs: [] })).toEqual(plain)
    expect(importDesignTokens(plain)).not.toHaveProperty('colorPairs')
  })

  test('revalidates imported color pairs', () => {
    expect(() =>
      importDesignTokens({ $extensions: { 'org.segnavia': { colorPairs: [{ text: 'Bad Name', background: 'ink' }] } } }),
    ).toThrow(/names must start with a lowercase letter/)
  })

  test('revalidates an imported logo', () => {
    expect(() => importBrandLogo({ $extensions: { 'org.segnavia': { logo: { src: 'logo.svg', alt: 'House' } } } })).toThrow(
      /logo src must be a safe data:image\/ or an absolute https URL/,
    )
  })

  test('round-trips colors, dimensions and font families', () => {
    const tokens = {
      colors: { ink: '#123456', wash: '#abcdef80' },
      dimensions: {
        pixels: { value: 12, unit: 'px' as const },
        root: { value: 1.5, unit: 'rem' as const },
        millimeters: { value: 10, unit: 'mm' as const },
        points: { value: 9, unit: 'pt' as const },
        centimeters: { value: 2, unit: 'cm' as const },
        inches: { value: 1, unit: 'in' as const },
      },
      fontFamilies: { body: ['Noto Sans', 'sans-serif'] },
    }
    expect(importDesignTokens(exportDesignTokens(tokens))).toEqual(tokens)
  })

  test('refuses em on export by token name', () => {
    expect(() => exportDesignTokens({ dimensions: { spacing: { value: 1, unit: 'em' } } })).toThrow(/spacing.*em/)
  })

  test('flattens groups, accepts a string family and resolves alias chains', () => {
    expect(
      importDesignTokens({
        palette: { $type: 'color', ink: { $value: { colorSpace: 'srgb', components: [0, 0, 0], hex: '#000000' } } },
        aliases: { $type: 'color', first: { $value: '{palette.ink}' }, second: { $value: '{aliases.first}' } },
        typography: { $type: 'fontFamily', body: { $value: 'serif' } },
      }),
    ).toEqual({
      colors: { 'palette-ink': '#000000', 'aliases-first': '#000000', 'aliases-second': '#000000' },
      dimensions: {},
      fontFamilies: { 'typography-body': ['serif'] },
    })
  })

  test('keeps prototype-key group names in flattened paths', () => {
    const red = { colorSpace: 'srgb', components: [1, 0, 0], hex: '#ff0000' }
    expect(importDesignTokens({ constructor: { $type: 'color', primary: { $value: red } } }).colors).toEqual({
      'constructor-primary': '#ff0000',
    })
    expect(() => importDesignTokens({ toString: { $type: 'color', secondary: { $value: red } } })).toThrow(
      /toString\.secondary.*"toString-secondary"/,
    )
  })

  test.each([
    [{ bad: { $ref: '#/color/ink' } }, /bad.*\$ref/],
    [{ bad: { $type: 'shadow', token: { $value: 1 } } }, /bad.*unknown \$type/],
    [{ bad: { $type: 'color', token: { $value: { colorSpace: 'display-p3', components: [0, 0, 0] } } } }, /bad.token.*display-p3/],
    [{ bad: { $type: 'color', token: { $value: '{missing.token}' } } }, /bad.token.*unresolved/],
    [{ bad: { $type: 'color', first: { $value: '{bad.second}' }, second: { $value: '{bad.first}' } } }, /cyclic alias/],
  ])('refuses unsupported import %p with its path', (input, message) => {
    expect(() => importDesignTokens(input)).toThrow(message)
  })
})

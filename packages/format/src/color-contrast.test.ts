import { describe, expect, test } from 'bun:test'
import { colorPairContrast } from './color-contrast.ts'

function contrast(text: string, background: string) {
  const [result] = colorPairContrast({ colors: { text, background }, colorPairs: [{ text: 'text', background: 'background' }] })
  if (!result) throw new Error('expected one result for one pair')
  return result
}

describe('colorPairContrast', () => {
  test.each([
    { text: '#ffffff', background: '#c49d63', ratio: 2.5149, body: false, large: false },
    { text: '#1a1f38', background: '#c49d63', ratio: 6.4379, body: true, large: true },
    { text: '#777777', background: '#ffffff', ratio: 4.4781, body: false, large: true },
    { text: '#000', background: '#fff', ratio: 21, body: true, large: true },
    // Half-opaque black over white shows as a mid gray, not as black.
    { text: '#00000080', background: '#ffffff', ratio: 4.0041, body: false, large: true },
    { text: '#ffffffff', background: '#c49d63ff', ratio: 2.5149, body: false, large: false },
  ])('measures $text on $background', ({ text, background, ratio, body, large }) => {
    const result = contrast(text, background)
    expect(result.ratio).toBeCloseTo(ratio, 4)
    expect(result).toMatchObject({ body, large })
  })

  test('leaves a translucent background unmeasured', () => {
    expect(contrast('#000000', '#ffffffcc')).toEqual({ text: 'text', background: 'background', ratio: null, body: null, large: null })
  })

  test('reports each pair by name in order, and nothing without pairs', () => {
    const colors = { ink: '#000000', paper: '#ffffff' }
    const colorPairs = [
      { text: 'paper', background: 'ink' },
      { text: 'ink', background: 'paper' },
    ]
    expect(colorPairContrast({ colors, colorPairs }).map(({ text, background }) => ({ text, background }))).toEqual(colorPairs)
    expect(colorPairContrast({ colors })).toEqual([])
  })

  test.each(['missing', 'constructor'])('refuses the unknown color %s', (name) => {
    expect(() => colorPairContrast({ colors: { ink: '#000000' }, colorPairs: [{ text: 'ink', background: name }] })).toThrow(
      `tokens.colorPairs.0.background could not be resolved: "${name}" is unknown in tokens.colors; ` +
        `add tokens.colors.${name} or remove the pair to clear this refusal`,
    )
  })
})

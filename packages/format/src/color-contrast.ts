import type { DesignTokens } from './design-tokens.ts'
import { type HexChannels, hexChannels } from './hex-color.ts'

/** The least ratio WCAG 2.2 SC 1.4.3 accepts for each size of text. */
const MINIMUM_RATIO = { body: 4.5, large: 3 } as const

export interface ColorPairContrast {
  text: string
  background: string
  /** The unrounded contrast ratio, or null when a translucent background leaves the color behind the text unknown. */
  ratio: number | null
  /** Whether the pair passes for body text. */
  body: boolean | null
  /** Whether the pair passes for large text. */
  large: boolean | null
}

function linear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
}

function luminance([red, green, blue]: HexChannels['components']): number {
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue)
}

function composited(text: HexChannels, background: HexChannels): HexChannels['components'] {
  const over = (index: 0 | 1 | 2) => text.components[index] * text.alpha + background.components[index] * (1 - text.alpha)
  return [over(0), over(1), over(2)]
}

function contrastRatio(text: HexChannels, background: HexChannels): number | null {
  if (background.alpha < 1) return null
  const first = luminance(composited(text, background))
  const second = luminance(background.components)
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
}

function namedColor(tokens: DesignTokens, path: string, name: string): HexChannels {
  const colors = tokens.colors ?? {}
  const hex = Object.hasOwn(colors, name) ? colors[name] : undefined
  if (hex === undefined) {
    throw new Error(
      `${path} could not be resolved: ${JSON.stringify(name)} is unknown in tokens.colors; ` +
        `add tokens.colors.${name} or remove the pair to clear this refusal`,
    )
  }
  return hexChannels(hex)
}

/** Measures each color pair in order. A low ratio is reported, never refused. */
export function colorPairContrast(tokens: DesignTokens): ColorPairContrast[] {
  return (tokens.colorPairs ?? []).map(({ text, background }, index) => {
    const path = `tokens.colorPairs.${String(index)}`
    const ratio = contrastRatio(namedColor(tokens, `${path}.text`, text), namedColor(tokens, `${path}.background`, background))
    return {
      text,
      background,
      ratio,
      body: ratio === null ? null : ratio >= MINIMUM_RATIO.body,
      large: ratio === null ? null : ratio >= MINIMUM_RATIO.large,
    }
  })
}

import { z } from 'zod'
import { closedObject } from './closed-object.ts'
import { ColorPair } from './color-pair.ts'
import { FontManifest } from './fonts.ts'
import { languageConflict } from './language-script.ts'
import { RequiredLogicalMargin } from './margins.ts'
import { Motif } from './motif.ts'
import { Orientation, Paper } from './paper.ts'

import { Dimension, DirectionMarker, DirectionRule, HexColor, StyleName, TokenReference } from './style-values.ts'

export { Dimension, HexColor, STYLE_NAME, TokenReference } from './style-values.ts'

export const DATA_IMAGE_MEDIA_TYPES = String.raw`(?:png|jpeg|gif|webp|svg\+xml)`
const LOGO_DATA_IMAGE = new RegExp(`^data:image/${DATA_IMAGE_MEDIA_TYPES}(?:[;,])`, 'i')

const LogoSource = z.string().refine(
  (src) => {
    if (LOGO_DATA_IMAGE.test(src.trim())) return true
    try {
      return new URL(src).protocol === 'https:'
    } catch {
      return false
    }
  },
  { error: 'logo src must be a safe data:image/ or an absolute https URL' },
)

const LogoText = {
  alt: z.string(),
  lang: z.string().optional(),
  dir: z.enum(['ltr', 'rtl']).optional(),
} as const

export const LogoVersion = closedObject({ src: LogoSource, ...LogoText }).partial({ alt: true })
export type LogoVersion = z.infer<typeof LogoVersion>

export const BrandLogo = closedObject({ src: LogoSource, ...LogoText, versions: z.record(StyleName, LogoVersion).optional() })
export type BrandLogo = z.infer<typeof BrandLogo>

export type TextStyleKind = 'paragraph' | 'character'
export type TextStyleTokenGroup = 'colors' | 'dimensions' | 'fontFamilies'

const DimensionValue = z.union([TokenReference, Dimension])
// CSS drops a whole declaration that holds a negative size, so a box size is refused instead.
const BoxSize = DimensionValue.refine((size) => !('value' in size) || size.value >= 0, {
  error: 'box sizes cannot be negative; use zero or a positive value to clear this refusal',
})
export const PADDING_SIDES = ['blockStart', 'blockEnd', 'inlineStart', 'inlineEnd'] as const
/** The CSS property that carries each side's padding. */
export const PADDING_CSS_PROPERTIES = {
  blockStart: 'padding-block-start',
  blockEnd: 'padding-block-end',
  inlineStart: 'padding-inline-start',
  inlineEnd: 'padding-inline-end',
} as const satisfies Record<(typeof PADDING_SIDES)[number], string>
// A side left out has no padding.
const PaddingSides = closedObject({
  blockStart: BoxSize.optional(),
  blockEnd: BoxSize.optional(),
  inlineStart: BoxSize.optional(),
  inlineEnd: BoxSize.optional(),
})
export type PaddingSides = z.infer<typeof PaddingSides>
const WordSpacingPercentage = z.number().refine((value) => validWordSpacing({ minimum: value, desired: value, maximum: value }), {
  error:
    'word spacing percentages must be from 0 to 1000 with no more than two decimal places; ' +
    'use a percentage in that range rounded to two decimal places to clear this refusal',
})
const WordSpacingShape = closedObject({
  minimum: WordSpacingPercentage,
  desired: WordSpacingPercentage,
  maximum: WordSpacingPercentage,
})
export const WordSpacing = WordSpacingShape.refine((value) => validWordSpacing(value), {
  error:
    'wordSpacing must have minimum less than or equal to desired and desired less than or equal to maximum; ' +
    'put the three percentages in order from minimum to maximum to clear this refusal',
})
export type WordSpacing = z.infer<typeof WordSpacing>

/** Whether a padding names its sides rather than one size for all four. */
export function isPaddingSides(padding: NonNullable<TextStyle['padding']>): padding is PaddingSides {
  return !('token' in padding) && !('value' in padding)
}

export function validWordSpacing(value: { minimum: number; desired: number; maximum: number }): boolean {
  const percentages = [value.minimum, value.desired, value.maximum]
  return (
    percentages.every((part) => Number.isFinite(part) && part >= 0 && part <= 1000 && Number(part.toFixed(2)) === part) &&
    value.minimum <= value.desired &&
    value.desired <= value.maximum
  )
}

export function serializeWordSpacing(value: WordSpacing): string {
  return `${String(value.minimum)}% ${String(value.desired)}% ${String(value.maximum)}%`
}

export function parseWordSpacing(value: string): WordSpacing | undefined {
  const match = /^(\d+(?:\.\d{1,2})?)%\s+(\d+(?:\.\d{1,2})?)%\s+(\d+(?:\.\d{1,2})?)%$/.exec(value.trim())
  if (!match) return undefined
  const parsed = { minimum: Number(match[1]), desired: Number(match[2]), maximum: Number(match[3]) }
  return validWordSpacing(parsed) ? parsed : undefined
}

export const COMPOSER_VALUES = ['paragraph', 'single-line'] as const

const TextProperties = {
  kind: z.enum(['paragraph', 'character']),
  basedOn: StyleName.optional(),
  fontFamily: z.union([TokenReference, z.array(z.string().min(1)).min(1)]).optional(),
  fontSize: DimensionValue.optional(),
  lineHeight: z.union([z.number(), TokenReference, Dimension]).optional(),
  fontWeight: z.number().int().min(100).max(900).multipleOf(100).optional(),
  fontStyle: z.enum(['normal', 'italic']).optional(),
  textTransform: z.enum(['none', 'uppercase']).optional(),
  fontVariantCaps: z.enum(['normal', 'small-caps']).optional(),
  color: z.union([TokenReference, HexColor]).optional(),
  shading: z.union([TokenReference, HexColor]).optional(),
  border: closedObject({
    color: z.union([TokenReference, HexColor]),
    width: BoxSize,
    radius: BoxSize.optional(),
  }).optional(),
  padding: z.union([BoxSize, PaddingSides]).optional(),
  ruleAbove: DirectionRule.optional(),
  ruleBelow: DirectionRule.optional(),
  marker: DirectionMarker.optional(),
  boxWidth: z.enum(['column', 'text']).optional(),
  letterSpacing: DimensionValue.optional(),
  textAlign: z.enum(['start', 'end', 'center', 'justify']).optional(),
  textAlignLast: z.enum(['start', 'end', 'center', 'justify']).optional(),
  spaceBefore: DimensionValue.optional(),
  spaceAfter: DimensionValue.optional(),
  indent: DimensionValue.optional(),
  keepWithNext: z.boolean().optional(),
  keepTogether: z.boolean().optional(),
  keepLastWords: z.number().int().min(2).max(5).optional(),
  composer: z.enum(COMPOSER_VALUES).optional(),
  wordSpacing: WordSpacing.optional(),
  hyphenate: z.boolean().optional(),
} as const

const LanguageStyle = closedObject({
  fontFamily: TextProperties.fontFamily.unwrap(),
  sizeAdjust: z.number().positive().optional(),
  fontWeight: TextProperties.fontWeight,
  fontStyle: TextProperties.fontStyle,
  letterSpacing: TextProperties.letterSpacing,
  color: TextProperties.color,
})

const TextStyleShape = {
  ...TextProperties,
  nestedStyles: z
    .array(
      z.union([
        closedObject({ style: StyleName, words: z.number().int().positive() }),
        closedObject({ style: StyleName, through: z.string().min(1) }),
      ]),
    )
    .optional(),
  digitStyle: StyleName.optional(),
  languages: z.record(z.string(), LanguageStyle).optional(),
  surroundingMarks: z.enum(['base', 'phrase']).optional(),
}

export const KEEP_WITH_CUSTOM_PROPERTY = '--segnavia-keep-with'
export const COMPOSER_CUSTOM_PROPERTY = '--segnavia-composer'
export const WORD_SPACING_CUSTOM_PROPERTY = '--segnavia-word-spacing'
export const HYPHENATE_CUSTOM_PROPERTY = '--segnavia-hyphenate'

export interface CompositionCustomProperties {
  getPropertyValue(name: string): string
}

export interface CompositionStyleReader {
  composerProperty: string
  composerValues: readonly NonNullable<TextStyle['composer']>[]
  spacingProperty: string
  hyphenateProperty: string
  parseSpacing: typeof parseWordSpacing
}

export function readCompositionStyleWith(
  properties: CompositionCustomProperties,
  reader: CompositionStyleReader,
): Pick<TextStyle, 'composer' | 'wordSpacing' | 'hyphenate'> {
  const composerValue = properties.getPropertyValue(reader.composerProperty).trim()
  const composer = reader.composerValues.find((value) => value === composerValue)
  const spacingValue = reader.parseSpacing(properties.getPropertyValue(reader.spacingProperty))
  const hyphenateValue = properties.getPropertyValue(reader.hyphenateProperty).trim()
  return {
    ...(composer === undefined ? {} : { composer }),
    ...(spacingValue ? { wordSpacing: spacingValue } : {}),
    ...(hyphenateValue === 'true' || hyphenateValue === 'false' ? { hyphenate: hyphenateValue === 'true' } : {}),
  }
}

export function readCompositionStyle(properties: CompositionCustomProperties): Pick<TextStyle, 'composer' | 'wordSpacing' | 'hyphenate'> {
  return readCompositionStyleWith(properties, {
    composerProperty: COMPOSER_CUSTOM_PROPERTY,
    composerValues: COMPOSER_VALUES,
    spacingProperty: WORD_SPACING_CUSTOM_PROPERTY,
    hyphenateProperty: HYPHENATE_CUSTOM_PROPERTY,
    parseSpacing: parseWordSpacing,
  })
}

type TextStyleProperty = Exclude<keyof typeof TextProperties, 'kind' | 'basedOn'>
interface TextStylePropertyFact {
  kinds: readonly TextStyleKind[]
  tokenGroup?: TextStyleTokenGroup | undefined
  cssProperty: string
}

export const TEXT_STYLE_PROPERTIES = {
  fontFamily: { kinds: ['paragraph', 'character'], tokenGroup: 'fontFamilies', cssProperty: 'font-family' },
  fontSize: { kinds: ['paragraph', 'character'], tokenGroup: 'dimensions', cssProperty: 'font-size' },
  lineHeight: { kinds: ['paragraph', 'character'], tokenGroup: 'dimensions', cssProperty: 'line-height' },
  fontWeight: { kinds: ['paragraph', 'character'], cssProperty: 'font-weight' },
  fontStyle: { kinds: ['paragraph', 'character'], cssProperty: 'font-style' },
  textTransform: { kinds: ['paragraph', 'character'], cssProperty: 'text-transform' },
  fontVariantCaps: { kinds: ['paragraph', 'character'], cssProperty: 'font-variant-caps' },
  color: { kinds: ['paragraph', 'character'], tokenGroup: 'colors', cssProperty: 'color' },
  shading: { kinds: ['paragraph', 'character'], tokenGroup: 'colors', cssProperty: 'background-color' },
  border: { kinds: ['paragraph', 'character'], cssProperty: 'border' },
  padding: { kinds: ['paragraph', 'character'], tokenGroup: 'dimensions', cssProperty: 'padding' },
  ruleAbove: { kinds: ['paragraph'], cssProperty: 'border-block-start' },
  ruleBelow: { kinds: ['paragraph'], cssProperty: 'border-block-end' },
  marker: { kinds: ['paragraph'], cssProperty: 'content' },
  boxWidth: { kinds: ['paragraph'], cssProperty: 'inline-size' },
  letterSpacing: { kinds: ['paragraph', 'character'], tokenGroup: 'dimensions', cssProperty: 'letter-spacing' },
  textAlign: { kinds: ['paragraph'], cssProperty: 'text-align' },
  textAlignLast: { kinds: ['paragraph'], cssProperty: 'text-align-last' },
  spaceBefore: { kinds: ['paragraph'], tokenGroup: 'dimensions', cssProperty: 'margin-block-start' },
  spaceAfter: { kinds: ['paragraph'], tokenGroup: 'dimensions', cssProperty: 'margin-block-end' },
  indent: { kinds: ['paragraph'], tokenGroup: 'dimensions', cssProperty: 'text-indent' },
  keepWithNext: { kinds: ['paragraph'], cssProperty: KEEP_WITH_CUSTOM_PROPERTY },
  keepTogether: { kinds: ['paragraph'], cssProperty: 'break-inside' },
  keepLastWords: { kinds: ['paragraph'], cssProperty: '--segnavia-keep-last-words' },
  composer: { kinds: ['paragraph'], cssProperty: COMPOSER_CUSTOM_PROPERTY },
  wordSpacing: { kinds: ['paragraph'], cssProperty: WORD_SPACING_CUSTOM_PROPERTY },
  hyphenate: { kinds: ['paragraph'], cssProperty: HYPHENATE_CUSTOM_PROPERTY },
} as const satisfies Record<TextStyleProperty, TextStylePropertyFact>

export const TextStyle = closedObject(TextStyleShape).superRefine((style, ctx) => {
  const conflict = languageConflict(style.languages ?? {})
  if (conflict) ctx.addIssue({ code: 'custom', path: ['languages', conflict.tag], message: conflict.message })
  const properties = { ...TEXT_STYLE_PROPERTIES, nestedStyles: { kinds: ['paragraph'] }, digitStyle: { kinds: ['paragraph'] } }
  for (const [property, fact] of Object.entries(properties)) {
    const supplied = Reflect.get(style, property) !== undefined
    if (supplied && !fact.kinds.some((kind) => kind === style.kind)) {
      ctx.addIssue({
        code: 'custom',
        path: [property],
        message:
          `${property} is not allowed on a ${style.kind} text style; remove ${property} or ` +
          `change kind to ${fact.kinds.join(' or ')} to clear this refusal`,
      })
    }
  }
})
export type TextStyle = z.infer<typeof TextStyle>

/** The most `basedOn` links a text style chain may have. */
export const MAX_BASED_ON_LINKS = 8

export function flattenTextStyle(style: TextStyle, lookup: (name: string) => TextStyle | undefined): TextStyle {
  const chain: TextStyle[] = []
  let current: TextStyle | undefined = style
  while (current && chain.length <= MAX_BASED_ON_LINKS) {
    chain.unshift(current)
    current = current.basedOn === undefined ? undefined : lookup(current.basedOn)
  }
  const flattened = { ...style }
  const languages: NonNullable<TextStyle['languages']> = {}
  for (const entry of chain) {
    Object.assign(flattened, entry)
    Object.assign(languages, entry.languages)
  }
  if (flattened.languages) flattened.languages = languages
  return flattened
}

export const PageGeometry = closedObject({
  paper: Paper,
  orientation: Orientation,
  margin: RequiredLogicalMargin,
  columns: closedObject({ count: z.number().int().min(1), gap: z.number().nonnegative() }).optional(),
})
export type PageGeometry = z.infer<typeof PageGeometry>

const NamedRecord = <T extends z.ZodType>(value: T) => z.record(StyleName, value)

export const StyleSets = NamedRecord(NamedRecord(closedObject({ ...TextStyleShape, kind: TextProperties.kind.optional() })))
export type StyleSets = z.infer<typeof StyleSets>

export const StyleSheet = closedObject({
  logo: BrandLogo.optional(),
  tokens: closedObject({
    colors: NamedRecord(HexColor).optional(),
    dimensions: NamedRecord(Dimension).optional(),
    fontFamilies: NamedRecord(z.array(z.string().min(1)).min(1)).optional(),
    colorPairs: z.array(ColorPair).optional(),
  }).optional(),
  textStyles: NamedRecord(TextStyle).optional(),
  pageGeometries: NamedRecord(PageGeometry).optional(),
  motifs: z.array(Motif).optional(),
  fonts: FontManifest.optional(),
  css: z.string().optional(),
}).superRefine((sheet, ctx) => {
  for (const [name, style] of Object.entries(sheet.textStyles ?? {})) {
    if (!style.basedOn || !style.languages) continue
    const inherited = flattenTextStyle(style, (parent) => sheet.textStyles?.[parent]).languages
    if (!inherited) continue
    const conflict = languageConflict(inherited)
    if (conflict) ctx.addIssue({ code: 'custom', path: ['textStyles', name, 'languages', conflict.tag], message: conflict.message })
  }
  const seen = new Map<string, number>()
  for (const [index, motif] of (sheet.motifs ?? []).entries()) {
    const previous = seen.get(motif.key)
    if (previous !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['motifs', index, 'key'],
        message:
          `motif key ${JSON.stringify(motif.key)} duplicates motifs.${String(previous)}.key; give every motif a unique key to clear ` +
          `this refusal`,
      })
    } else seen.set(motif.key, index)
  }
})
export type StyleSheet = z.infer<typeof StyleSheet>

export const Brand = StyleSheet
export type Brand = StyleSheet

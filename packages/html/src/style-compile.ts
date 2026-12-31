import {
  type Dimension,
  type FontManifest,
  flattenTextStyle,
  isPaddingSides,
  type MergedStyleSheet,
  type Motif,
  mergeStyleSheets,
  PADDING_CSS_PROPERTIES,
  PADDING_SIDES,
  type PageGeometry,
  type StyleOrigin,
  type StyleSets,
  type StyleSheet,
  serializeWordSpacing,
  styleSetViews,
  TEXT_STYLE_PROPERTIES,
  type TextStyle,
  type TextStyleTokenGroup,
} from '@segnavia/format'
import { textBlockSelector } from './book/dom.ts'
import { sanitizeBookCss } from './book-css.ts'
import { quoteFamily } from './css-family.ts'
import { cssTokens } from './css-tokens.ts'
import { type CssPreflightFinding, cssCustomPropertyDefinitions } from './sanitize-css.ts'
import { languageAttribute, languageAttributeKey, styleSetAttribute, textStyleClass } from './style-names.ts'

import { joinedEnd, joinedStart } from './text-boxes.ts'

const LAYER_ORDER = '@layer segnavia.base, segnavia.brand, segnavia.document, segnavia.author;'
const DEFAULT_BASE_CSS = ''

export interface CompileStyleSheetOptions {
  brand?: StyleSheet
  document: StyleSheet
  styleSets?: StyleSets | undefined
  baseCss?: string
  preflight?: CssPreflightFinding[]
}

export type CompileStyleSheetResult =
  | { ok: true; sheets: string[]; geometries: Record<string, PageGeometry>; motifs: Motif[]; fonts: FontManifest }
  | { ok: false; refusal: string }

const TOKEN_PREFIX: Record<TextStyleTokenGroup, string> = {
  colors: 'color',
  dimensions: 'size',
  fontFamilies: 'family',
}

export function tokenVariable(group: TextStyleTokenGroup, name: string): string {
  return `var(--segnavia-${TOKEN_PREFIX[group]}-${name})`
}

function dimension(value: Dimension): string {
  return `${value.value}${value.unit}`
}

function familyStack(families: readonly string[]): string {
  return families.map((family) => quoteFamily(family, { quote: 'when-needed', controlCharacter: 'escape' })).join(',')
}

function tokenValue(group: TextStyleTokenGroup, value: unknown): string {
  if (group === 'dimensions') return dimension(value as Dimension)
  if (group === 'fontFamilies') return familyStack(value as string[])
  return value as string
}

function tokensCss(sheet: MergedStyleSheet, origin: StyleOrigin): string {
  const declarations: string[] = []
  for (const group of ['colors', 'dimensions', 'fontFamilies'] as const) {
    for (const [name, entry] of Object.entries(sheet.tokens[group])) {
      if (entry.origin === origin) declarations.push(`--segnavia-${TOKEN_PREFIX[group]}-${name}:${tokenValue(group, entry.value)}`)
    }
  }
  return declarations.length === 0 ? '' : `:root{${declarations.join(';')}}`
}

function styleValue(property: keyof typeof TEXT_STYLE_PROPERTIES, value: unknown): string | undefined {
  if (property === 'keepWithNext') return value === true ? 'next' : undefined
  if (property === 'keepTogether') return value === true ? 'avoid' : undefined
  if (property === 'wordSpacing') return serializeWordSpacing(value as NonNullable<TextStyle['wordSpacing']>)
  if (typeof value === 'object' && value !== null && 'token' in value) {
    const fact = TEXT_STYLE_PROPERTIES[property]
    if (!('tokenGroup' in fact)) return undefined
    const group: TextStyleTokenGroup = fact.tokenGroup
    return tokenVariable(group, String(value.token))
  }
  if (property === 'fontFamily') return familyStack(value as string[])
  if (typeof value === 'object' && value !== null && 'value' in value && 'unit' in value) return dimension(value as Dimension)
  return String(value)
}

function borderCss(border: NonNullable<TextStyle['border']>): string {
  const width = styleValue('padding', border.width) ?? '0'
  const color = styleValue('color', border.color) ?? 'currentColor'
  const declarations = [`border:${width} solid ${color}`]
  if (border.radius) {
    const radius = styleValue('padding', border.radius) ?? '0'
    for (const corner of ['start-start', 'start-end', 'end-start', 'end-end']) {
      declarations.push(`border-${corner}-radius:${radius}`)
    }
  }
  return declarations.join(';')
}

function paddingCss(padding: NonNullable<TextStyle['padding']>): string {
  if (!isPaddingSides(padding)) return `padding:${styleValue('padding', padding) ?? '0'}`
  const sides = PADDING_SIDES.map(
    (side) => `${PADDING_CSS_PROPERTIES[side]}:${styleValue('padding', padding[side] ?? { value: 0, unit: 'pt' }) ?? '0'}`,
  )
  return sides.join(';')
}

function widthCss(style: Partial<TextStyle>): string {
  if (style.boxWidth === 'column') return 'inline-size:auto'
  const start = style.textAlign === 'center' || style.textAlign === 'end' ? 'auto' : '0'
  const end = style.textAlign === 'end' ? '0' : 'auto'
  return `inline-size:fit-content;max-inline-size:100%;box-sizing:border-box;margin-inline-start:${start};margin-inline-end:${end}`
}

function declarationsFor(style: Partial<TextStyle>): string {
  const declarations: string[] = []
  for (const [property, fact] of Object.entries(TEXT_STYLE_PROPERTIES) as [
    keyof typeof TEXT_STYLE_PROPERTIES,
    (typeof TEXT_STYLE_PROPERTIES)[keyof typeof TEXT_STYLE_PROPERTIES],
  ][]) {
    const value = style[property as keyof TextStyle]
    if (value === undefined) continue
    if (property === 'border' && style.border) {
      declarations.push(borderCss(style.border))
      continue
    }
    if (property === 'padding' && style.padding) {
      declarations.push(paddingCss(style.padding))
      continue
    }
    if (property === 'boxWidth' || property === 'marker' || property === 'ruleAbove' || property === 'ruleBelow') continue
    const compiled = styleValue(property, value)
    if (compiled !== undefined) declarations.push(`${fact.cssProperty}:${compiled}`)
  }
  return declarations.join(';')
}

export function ruleStyle(edge: 'start' | 'end', rule: TextStyle['ruleAbove'], gapProperty = `padding-block-${edge}`): string {
  if (!rule) return ''
  const { color, width, offset } = rule
  const paint = typeof color === 'string' ? color : tokenVariable('colors', color.token)
  const gap = offset ? `${String(offset.value)}${offset.unit}` : '0'
  return `border-block-${edge}:${String(width.value)}${width.unit} solid ${paint}!important;${gapProperty}:${gap}!important;`
}

function paragraphRules(name: string, style: TextStyle, scope: string): string {
  const block = `.${textStyleClass(name)}${scope}[data-segnavia-paragraph-rules]`
  const display = 'content:"";display:block;pointer-events:none'
  const rules: string[] = []
  if (style.ruleAbove) rules.push(`${block}::before{${display};${ruleStyle('start', style.ruleAbove)}}`)
  if (style.ruleBelow) {
    rules.push(`${block}::after{${display};${ruleStyle('end', style.ruleBelow)}}`)
    // Extend the closing rule's box across the measured gap. The negative margin
    // cancels that extension inside the formatting context, preserving the gap.
    const joined = `${block}[${joinedEnd}]`
    rules.push(`${joined}{display:flow-root}${joined}:is(li,summary){display:flow-root list-item}`)
    rules.push(
      `${joined}::after{${display};${ruleStyle('start', style.ruleBelow, 'margin-block-start')}` +
        'border-block-end:0!important;padding-block-end:var(--segnavia-box-gap,0px)!important;' +
        'margin-block-end:calc(-1 * var(--segnavia-box-gap,0px));background-color:inherit;border-inline:inherit;' +
        'margin-inline-start:calc(-1 * var(--segnavia-box-start-width,0px));' +
        'margin-inline-end:calc(-1 * var(--segnavia-box-end-width,0px))}',
    )
  }
  return rules.join('')
}

const joinedEdges =
  `[${joinedEnd}]{border-block-end-width:0;border-end-start-radius:0;border-end-end-radius:0;${PADDING_CSS_PROPERTIES.blockEnd}:0}` +
  `[${joinedStart}]{border-block-start-width:0;border-start-start-radius:0;border-start-end-radius:0;` +
  `${PADDING_CSS_PROPERTIES.blockStart}:0}` +
  `:where([${joinedEnd}]){position:relative;--segnavia-box-content:none}` +
  `[${joinedEnd}]:not([data-segnavia-paragraph-rules~="end"])::after{content:var(--segnavia-box-content,none);position:absolute;` +
  'pointer-events:none;box-sizing:border-box;' +
  'inset-block-start:100%;inset-inline-start:calc(-1 * var(--segnavia-box-start-width));' +
  'inset-inline-end:calc(-1 * var(--segnavia-box-end-width));block-size:var(--segnavia-box-gap);' +
  'background-color:inherit;border-inline:inherit}'

function textStylesCss(sheet: MergedStyleSheet, origin: StyleOrigin, scope = ''): string {
  const entries = Object.entries(sheet.textStyles)
  const boxes = entries.some(([, { value }]) => value.shading ?? value.border ?? value.padding)
  const rules: string[] = []
  for (const [name, entry] of entries) {
    if (entry.origin !== origin) continue
    const style = flattenTextStyle(entry.value, (parent) => sheet.textStyles[parent]?.value)
    rules.push(`.${textStyleClass(name)}${scope}{${declarationsFor(style)}}`)
    if (style.ruleAbove || style.ruleBelow) rules.push(paragraphRules(name, style, scope))
    if (style.boxWidth) rules.push(`.${textStyleClass(name)}${scope}${textBlockSelector}{${widthCss(style)}}`)
    for (const [tag, language] of Object.entries(style.languages ?? {})) {
      const declarations = declarationsFor(language)
      const size = String(language.sizeAdjust ?? 100)
      rules.push(
        `[${languageAttribute}="${languageAttributeKey(name, tag)}"]${scope}{unicode-bidi:isolate;font-size:${size}%;${declarations}}`,
      )
    }
  }
  // Last in the last typed layer: a brand or document style's own border or padding must not return at a joined edge.
  if (boxes && origin === 'document') rules.push(joinedEdges)
  return rules.join('')
}

function typedSheets(options: CompileStyleSheetOptions, sheet: MergedStyleSheet) {
  const styles = { brand: tokensCss(sheet, 'brand'), document: tokensCss(sheet, 'document') }
  const scoped = options.styleSets && Object.keys(options.styleSets).length > 0
  try {
    const views = scoped ? styleSetViews(sheet, options.styleSets) : new Map([['', sheet]])
    for (const [name, view] of views) {
      const target = name ? `[${styleSetAttribute}="${name}"]` : `[${styleSetAttribute}]`
      const scope = !scoped ? '' : name ? `:where(${target},${target} *)` : `:where(:not(${target},${target} *))`
      styles.brand += textStylesCss(view, 'brand', scope)
      styles.document += textStylesCss(view, 'document', scope)
    }
  } catch (error) {
    return { ok: false as const, refusal: String(error) }
  }
  return { ok: true as const, brandTypedCss: styles.brand, documentCss: styles.document }
}

function layer(name: string, css: string): string {
  return `@layer segnavia.${name}{${css}}`
}

export function baseLayerCss(css: string): string {
  return layer('base', css)
}

function balanceBlocks(css: string): string {
  let depth = 0
  let copiedUntil = 0
  let balanced = ''
  for (const token of cssTokens(css)) {
    const character = css[token.start]
    if (token.kind === 'open' && character === '{') depth++
    if (token.kind !== 'close' || character !== '}') continue
    if (depth > 0) {
      depth--
      continue
    }
    // Unmatched closing braces are omitted so wrapped text cannot end its containing layer.
    balanced += css.slice(copiedUntil, token.start)
    copiedUntil = token.end
  }
  return `${balanced}${css.slice(copiedUntil)}${'}'.repeat(depth)}`
}

/**
 * Compiles each free CSS value into a separate stylesheet so CSS parse recovery
 * cannot let an unfinished construct consume typed rules from a later sheet.
 */
export function compileStyleSheet(options: CompileStyleSheetOptions): CompileStyleSheetResult {
  const merged = mergeStyleSheets(options.brand, options.document)
  if (!merged.ok) return merged
  const { sheet } = merged
  const sheetsBySet = typedSheets(options, sheet)
  if (!sheetsBySet.ok) return sheetsBySet
  const { brandTypedCss, documentCss } = sheetsBySet
  const definitions = options.preflight
    ? cssCustomPropertyDefinitions(
        `${options.baseCss ?? DEFAULT_BASE_CSS}${brandTypedCss}${sheet.css.brand ?? ''}${documentCss}${sheet.css.document ?? ''}`,
      )
    : undefined
  const brandCss = balanceBlocks(sanitizeBookCss(sheet.css.brand, options.preflight, definitions).css)
  const authorCss = balanceBlocks(sanitizeBookCss(sheet.css.document, options.preflight, definitions).css)
  const sheets = [
    `${LAYER_ORDER}${baseLayerCss(options.baseCss ?? DEFAULT_BASE_CSS)}${layer('brand', brandTypedCss)}`,
    ...(brandCss === '' ? [] : [layer('brand', brandCss)]),
    layer('document', documentCss),
    ...(authorCss === '' ? [] : [layer('author', authorCss)]),
  ]
  return {
    ok: true,
    sheets,
    geometries: Object.fromEntries(Object.entries(sheet.pageGeometries).map(([name, entry]) => [name, entry.value])),
    motifs: sheet.motifs.map((entry) => entry.value),
    fonts: sheet.fonts,
  }
}

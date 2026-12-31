import type { BrandLogo } from './brand-logo.ts'
import type { ColorPair } from './color-pair.ts'
import type { DocumentShapeValue } from './document.ts'
import type { FontManifest } from './fonts.ts'
import { languageConflict } from './language-script.ts'
import type { Motif } from './motif.ts'
import {
  type Dimension,
  flattenTextStyle,
  type HexColor,
  isPaddingSides,
  MAX_BASED_ON_LINKS,
  PADDING_SIDES,
  type PageGeometry,
  type StyleSheet,
  TEXT_STYLE_PROPERTIES,
  type TextStyle,
  type TextStyleTokenGroup,
} from './style-sheet.ts'

export type StyleOrigin = 'brand' | 'document'
export interface OriginEntry<T> {
  origin: StyleOrigin
  value: T
}

export interface MergedStyleSheet {
  logo?: BrandLogo
  tokens: {
    colors: Record<string, OriginEntry<HexColor>>
    dimensions: Record<string, OriginEntry<Dimension>>
    fontFamilies: Record<string, OriginEntry<string[]>>
    colorPairs?: OriginEntry<ColorPair>[]
  }
  textStyles: Record<string, OriginEntry<TextStyle>>
  pageGeometries: Record<string, OriginEntry<PageGeometry>>
  motifs: OriginEntry<Motif>[]
  fonts: FontManifest
  css: { brand?: string; document?: string }
}

export type MergeStyleSheetsResult = { ok: true; sheet: MergedStyleSheet } | { ok: false; refusal: string }

export function brandLogo(document: StyleSheet | undefined, brand: StyleSheet | undefined): BrandLogo | undefined {
  return document?.logo ?? brand?.logo
}

function mergeRecord<T>(brand: Record<string, T> = {}, document: Record<string, T> = {}): Record<string, OriginEntry<T>> {
  return {
    ...Object.fromEntries(Object.entries(brand).map(([key, value]) => [key, { origin: 'brand' as const, value }])),
    ...Object.fromEntries(Object.entries(document).map(([key, value]) => [key, { origin: 'document' as const, value }])),
  }
}

function mergeColorPairs(brand: readonly ColorPair[] = [], document: readonly ColorPair[] = []): OriginEntry<ColorPair>[] {
  const merged = new Map<string, OriginEntry<ColorPair>>()
  const add = (origin: StyleOrigin, pair: ColorPair) => {
    // A style name holds no space, so the joined key names one pair.
    const key = `${pair.text} ${pair.background}`
    if (!merged.has(key)) merged.set(key, { origin, value: pair })
  }
  for (const pair of brand) add('brand', pair)
  for (const pair of document) add('document', pair)
  return [...merged.values()]
}

function motifRecord(motifs: readonly Motif[] | undefined): Record<string, Motif> {
  return Object.fromEntries((motifs ?? []).map((motif) => [motif.key, motif]))
}

function refusal(path: string, problem: string, remedy: string): MergeStyleSheetsResult {
  return { ok: false, refusal: `${path} could not be resolved: ${problem}; ${remedy} to clear this refusal` }
}

function validateBasedOn(styles: Record<string, OriginEntry<TextStyle>>): MergeStyleSheetsResult | undefined {
  for (const [name, entry] of Object.entries(styles)) {
    if (entry.value.basedOn === undefined) continue
    const parent = styles[entry.value.basedOn]
    if (!parent)
      return refusal(
        `textStyles.${name}.basedOn`,
        `style ${JSON.stringify(entry.value.basedOn)} is unknown`,
        'add that text style or remove basedOn',
      )
    if (parent.value.kind !== entry.value.kind) {
      return refusal(
        `textStyles.${name}.basedOn`,
        `${JSON.stringify(entry.value.basedOn)} is a ${parent.value.kind} style, not a ${entry.value.kind} style`,
        'name a text style of the same kind or remove basedOn',
      )
    }
    const chain = [name]
    let cursor: TextStyle | undefined = entry.value
    while (cursor?.basedOn !== undefined) {
      const nextName: string = cursor.basedOn
      if (chain.includes(nextName)) {
        return refusal(`textStyles.${name}.basedOn`, `the chain has a cycle ${[...chain, nextName].join(' -> ')}`, 'remove a basedOn link')
      }
      chain.push(nextName)
      if (chain.length > MAX_BASED_ON_LINKS + 1) {
        return refusal(
          `textStyles.${name}.basedOn`,
          `the inheritance chain is deeper than ${String(MAX_BASED_ON_LINKS)}`,
          `shorten the basedOn chain to at most ${String(MAX_BASED_ON_LINKS)} links`,
        )
      }
      cursor = styles[nextName]?.value
    }
  }
  return undefined
}

function tokenReference(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null || !('token' in value)) return undefined
  return typeof value.token === 'string' ? value.token : undefined
}

function validateToken(sheet: MergedStyleSheet, path: string, value: unknown, group: TextStyleTokenGroup) {
  const token = tokenReference(value)
  if (token === undefined || Object.hasOwn(sheet.tokens[group], token)) return undefined
  return refusal(
    `${path}.token`,
    `${JSON.stringify(token)} is unknown in tokens.${group}`,
    `add tokens.${group}.${token} or use a literal value`,
  )
}

function validateTokens(sheet: MergedStyleSheet, path: string, values: object): MergeStyleSheetsResult | undefined {
  for (const [property, fact] of Object.entries(TEXT_STYLE_PROPERTIES)) {
    if (!('tokenGroup' in fact)) continue
    const invalid = validateToken(sheet, `${path}.${property}`, Reflect.get(values, property), fact.tokenGroup)
    if (invalid) return invalid
  }
  return undefined
}

/** Checks an authored list, so a refusal's index is the one its author wrote. */
function validateColorPairs(sheet: MergedStyleSheet, origin: StyleOrigin, pairs: readonly ColorPair[] = []) {
  for (const [index, pair] of pairs.entries()) {
    for (const side of ['text', 'background'] as const) {
      const name = pair[side]
      if (Object.hasOwn(sheet.tokens.colors, name)) continue
      return refusal(
        `tokens.colorPairs.${String(index)}.${side}`,
        `${JSON.stringify(name)}, named by the ${origin}, is unknown in tokens.colors`,
        `add tokens.colors.${name} or remove the pair`,
      )
    }
  }
  return undefined
}

function validateBorder(sheet: MergedStyleSheet, path: string, border: TextStyle['border']) {
  if (!border) return undefined
  return (
    validateToken(sheet, `${path}.border.color`, border.color, 'colors') ??
    validateToken(sheet, `${path}.border.width`, border.width, 'dimensions') ??
    validateToken(sheet, `${path}.border.radius`, border.radius, 'dimensions')
  )
}

function paddingSizes(padding: TextStyle['padding']): Record<string, unknown> {
  if (!padding || !isPaddingSides(padding)) return { padding }
  return Object.fromEntries(PADDING_SIDES.map((side) => [`padding.${side}`, padding[side]]))
}

function validateBoxTokens(sheet: MergedStyleSheet, path: string, style: TextStyle) {
  const sizes = {
    pieceGap: style.pieceGap,
    ...paddingSizes(style.padding),
    'border.width': style.border?.width,
    'border.radius': style.border?.radius,
  }
  for (const [field, size] of Object.entries(sizes)) {
    const unknown = validateToken(sheet, `${path}.${field}`, size, 'dimensions')
    if (unknown) return unknown
    const token = tokenReference(size)
    if (token === undefined || (sheet.tokens.dimensions[token]?.value.value ?? 0) >= 0) continue
    return refusal(
      `${path}.${field}.token`,
      `${JSON.stringify(token)} is negative and a box size cannot be`,
      'use a token of zero or more, or a literal value',
    )
  }
  return undefined
}

function validateTextBox(sheet: MergedStyleSheet, path: string, style: TextStyle) {
  for (const name of ['ruleAbove', 'ruleBelow'] as const) {
    const rule = style[name]
    if (!rule) continue
    const invalid = validateTokens(sheet, `${path}.${name}`, rule)
    if (invalid) return invalid
  }
  return validateTokens(sheet, path, style) ?? validateBorder(sheet, path, style.border) ?? validateBoxTokens(sheet, path, style)
}

export function validateDirectionRuleColors(
  brand: StyleSheet | undefined,
  document: StyleSheet | undefined,
  layout: DocumentShapeValue['directionLayout'],
): void {
  if (!layout?.ruleAbove && !layout?.ruleBelow) return
  const merged = mergeStyleSheets(brand, document ?? {})
  if (!merged.ok) throw new Error(merged.refusal)
  for (const name of ['ruleAbove', 'ruleBelow'] as const) {
    const rule = layout[name]
    if (!rule) continue
    const invalid = validateTokens(merged.sheet, `directionLayout.${name}`, rule)
    if (invalid && !invalid.ok) throw new Error(invalid.refusal)
  }
}

function validateCharacterRules(sheet: MergedStyleSheet, path: string, style: TextStyle): MergeStyleSheetsResult | undefined {
  const references = new Map<string, string>()
  for (const [index, rule] of (style.nestedStyles ?? []).entries()) {
    references.set(`nestedStyles.${String(index)}.style`, rule.style)
  }
  if (style.digitStyle) references.set('digitStyle', style.digitStyle)
  for (const [field, name] of references) {
    const target = sheet.textStyles[name]?.value
    if (target?.kind === 'character') continue
    const reason = target ? 'a paragraph style' : 'unknown'
    return refusal(`${path}.${field}`, `style ${JSON.stringify(name)} is ${reason}`, 'name an existing character style')
  }
  return undefined
}

function validateStyles(sheet: MergedStyleSheet): MergeStyleSheetsResult | undefined {
  for (const [name, entry] of Object.entries(sheet.textStyles)) {
    const path = `textStyles.${name}`
    const invalid = validateTextBox(sheet, path, entry.value) ?? validateCharacterRules(sheet, path, entry.value)
    if (invalid) return invalid
    if (!entry.value.languages) continue
    const flattened = flattenTextStyle(entry.value, (parent) => sheet.textStyles[parent]?.value)
    const conflict = languageConflict(flattened.languages ?? {})
    if (conflict) return { ok: false, refusal: `${path}.languages.${conflict.tag}: ${conflict.message}` }
    for (const [tag, language] of Object.entries(entry.value.languages)) {
      const invalidLanguage = validateTokens(sheet, `${path}.languages.${tag}`, language)
      if (invalidLanguage) return invalidLanguage
    }
  }
  return undefined
}

export function mergeStyleSheets(brand: StyleSheet | undefined, document: StyleSheet): MergeStyleSheetsResult {
  const logo = brandLogo(document, brand)
  const colorPairs = mergeColorPairs(brand?.tokens?.colorPairs, document.tokens?.colorPairs)
  const sheet: MergedStyleSheet = {
    ...(logo === undefined ? {} : { logo }),
    tokens: {
      colors: mergeRecord(brand?.tokens?.colors, document.tokens?.colors),
      dimensions: mergeRecord(brand?.tokens?.dimensions, document.tokens?.dimensions),
      fontFamilies: mergeRecord(brand?.tokens?.fontFamilies, document.tokens?.fontFamilies),
      ...(colorPairs.length === 0 ? {} : { colorPairs }),
    },
    textStyles: mergeRecord(brand?.textStyles, document.textStyles),
    pageGeometries: mergeRecord(brand?.pageGeometries, document.pageGeometries),
    motifs: Object.values(mergeRecord(motifRecord(brand?.motifs), motifRecord(document.motifs))),
    fonts: { ...brand?.fonts, ...document.fonts },
    css: {
      ...(brand?.css === undefined ? {} : { brand: brand.css }),
      ...(document.css === undefined ? {} : { document: document.css }),
    },
  }
  return (
    validateColorPairs(sheet, 'brand', brand?.tokens?.colorPairs) ??
    validateColorPairs(sheet, 'document', document.tokens?.colorPairs) ??
    validateMergedStyles(sheet)
  )
}

export function validateMergedStyles(sheet: MergedStyleSheet): MergeStyleSheetsResult {
  return validateBasedOn(sheet.textStyles) ?? validateStyles(sheet) ?? { ok: true, sheet }
}

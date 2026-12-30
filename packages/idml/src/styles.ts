import type { TextDirection, TextStyle } from '@segnavia/format'
import { textStyleClass } from '@segnavia/html'
import { type Element, isTag } from 'domhandler'
import { resolvedCompositionProperties } from './composition-style.ts'
import { type FontMapper, faceDeclarations } from './fonts.ts'
import { namedStyleFacts } from './named-styles.ts'
import { ReportCollector } from './report.ts'
import { basedOnChain, findStyle } from './style-chain.ts'
import { type FontDeclarations, idmlDeclarations } from './style-declarations.ts'
import { isNamedStyle, repairInheritance } from './style-inheritance.ts'
import { consumesStyleProperty, STYLE_PROPERTY_MAPPINGS, stylePropertyMapping } from './style-mappings.ts'
import { reportableStyleProperties } from './style-property-report.ts'
import { styleSlugs } from './style-slug.ts'
import { type SplitStyle, splitStyles } from './text-style-fields.ts'
import type { IdmlStyle, IdmlSwatch } from './types.ts'
import { idmlDirection, localName } from './xml.ts'

const PARAGRAPH_ROOT = '$ID/[No paragraph style]'
const CHARACTER_ROOT = '$ID/[No character style]'
const OBJECT_ROOT = '$ID/[None]'
function text(element: Element): string {
  return element.children
    .map((child) => ('data' in child ? child.data : isTag(child) ? text(child) : ''))
    .join('')
    .trim()
}
function properties(element: Element): Record<string, string> {
  const result: Record<string, string> = { ...element.attribs }
  const holder = element.children.find((child): child is Element => isTag(child) && localName(child.name) === 'Properties')
  for (const child of holder?.children ?? []) {
    if (!isTag(child)) continue
    const value = text(child)
    if (value || child.children.some(isTag)) result[localName(child.name)] = value || '[entry]'
  }
  return result
}
export function parseStyles(roots: Element[], part: string): IdmlStyle[] {
  const result: IdmlStyle[] = []
  for (const element of roots) {
    const tag = localName(element.name)
    if (!isStyleTag(tag)) continue
    const values = properties(element)
    const id = values.Self
    if (!id) continue
    result.push({
      id,
      name: values.Name ?? id.split('/').at(-1) ?? id,
      kind: STYLE_KINDS[tag],
      ...(values.BasedOn ? { basedOn: values.BasedOn } : {}),
      properties: Object.fromEntries(Object.entries(values).filter(([name]) => !['Self', 'Name', 'BasedOn'].includes(name))),
      location: `${part}#${id}`,
    })
  }
  return result
}

const STYLE_KINDS = {
  ParagraphStyle: 'paragraph',
  CharacterStyle: 'character',
  ObjectStyle: 'object',
  TableStyle: 'table',
  CellStyle: 'cell',
} as const satisfies Record<string, IdmlStyle['kind']>

const isStyleTag = (tag: string): tag is keyof typeof STYLE_KINDS => Object.hasOwn(STYLE_KINDS, tag)

export function parseSwatches(roots: Element[]): IdmlSwatch[] {
  const result: IdmlSwatch[] = []
  for (const element of roots.filter((candidate) => localName(candidate.name) === 'Color')) {
    const id = element.attribs.Self
    if (!id) continue
    const name = element.attribs.Name ?? id
    const space = element.attribs.Space
    const values = (element.attribs.ColorValue ?? '').trim().split(/\s+/).map(Number).filter(Number.isFinite)
    const model = element.attribs.Model === 'Spot' ? 'spot' : space === 'RGB' ? 'rgb' : space === 'CMYK' ? 'cmyk' : 'named'
    result.push({ id, name, model, ...(values.length > 0 ? { values } : {}) })
  }
  return result
}

function rootName(kind: IdmlStyle['kind']): string {
  if (kind === 'paragraph') return PARAGRAPH_ROOT
  if (kind === 'character') return CHARACTER_ROOT
  if (kind === 'table') return '$ID/[No table style]'
  if (kind === 'cell') return '$ID/[None]'
  return OBJECT_ROOT
}

function rootStyle(styles: IdmlStyle[], kind: IdmlStyle['kind']): IdmlStyle | undefined {
  return styles.find((style) => style.kind === kind && (style.name === rootName(kind) || style.id.endsWith(`/${rootName(kind)}`)))
}

export function styleChain(styles: IdmlStyle[], id: string | undefined, kind: IdmlStyle['kind']): IdmlStyle[] {
  const root = rootStyle(styles, kind)
  const style = findStyle(styles, id, kind)
  const chain = style ? basedOnChain(styles, style) : []
  if (root && !chain.includes(root)) chain.unshift(root)
  return chain
}

export function flattenedStyle(styles: IdmlStyle[], id: string | undefined, kind: IdmlStyle['kind']): Record<string, string> {
  return Object.assign({}, ...styleChain(styles, id, kind).map((style) => style.properties))
}

export function slug(value: string): string {
  const normalized = value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return normalized || 'style'
}

const LANGUAGES: Record<string, string> = {
  '$ID/Hebrew': 'he',
  '$ID/English: USA': 'en-US',
  '$ID/English: UK': 'en-GB',
  '$ID/French': 'fr',
  '$ID/German': 'de',
  '$ID/Spanish': 'es',
  '$ID/Italian': 'it',
  '$ID/Arabic': 'ar',
}

function resolvedFontProperties(changed: Record<string, string>, resolved: Record<string, string>): Record<string, string> {
  if (changed.AppliedFont === undefined && changed.FontStyle === undefined) return {}
  return {
    ...(resolved.AppliedFont === undefined ? {} : { AppliedFont: resolved.AppliedFont }),
    ...(resolved.FontStyle === undefined ? {} : { FontStyle: resolved.FontStyle }),
  }
}

const PARAGRAPH_BOX_PROPERTIES = [
  'SpaceBefore',
  'SpaceAfter',
  'LeftIndent',
  'RightIndent',
  ...Object.keys(STYLE_PROPERTY_MAPPINGS).filter((name) => name.startsWith('ParagraphShading')),
]

function paragraphBoxOverrideProperties(
  changed: Record<string, string>,
  resolved: Record<string, string>,
  base: Record<string, string>,
): Record<string, string> {
  const touchesBox = Object.keys(changed).some((name) => PARAGRAPH_BOX_PROPERTIES.includes(name))
  const hasShading = [base.ParagraphShadingOn, resolved.ParagraphShadingOn].some((value) => value?.trim().toLowerCase() === 'true')
  if (!touchesBox || !hasShading) return changed
  const output = { ...changed }
  for (const name of PARAGRAPH_BOX_PROPERTIES) {
    if (resolved[name] !== undefined) output[name] = resolved[name]
  }
  return output
}

export class StyleMapper {
  private readonly byId: Map<string, IdmlStyle>
  private readonly source: IdmlStyle[]
  private readonly parents: Map<string, string>
  private readonly slugs: Map<string, string>
  private readonly classes = new Map<string, string>()
  private readonly used = new Set<string>()
  private readonly overrides = new Map<
    string,
    { name: string; properties: Record<string, string>; direction: TextDirection; location: string; resetShading: boolean }
  >()
  private readonly rawOverrides = new Map<string, { name: string; declarations: string }>()
  private nextOverride = 1
  private readonly reportedStyleProperties = new Set<string>()

  private readonly swatches: IdmlSwatch[]
  private readonly report: ReportCollector
  private readonly bookDirection: TextDirection
  private readonly fonts: FontMapper | undefined

  constructor(styles: IdmlStyle[], swatches: IdmlSwatch[], report: ReportCollector, bookDirection: TextDirection, fonts?: FontMapper) {
    this.swatches = swatches
    this.report = report
    this.bookDirection = bookDirection
    this.fonts = fonts
    const repaired = repairInheritance(styles)
    this.source = styles
    this.byId = new Map(repaired.styles.map((style) => [style.id, style]))
    this.parents = repaired.parents
    for (const fault of ['unknownParent', 'cycle', 'depth'] as const) {
      for (const name of repaired.faults[fault]) report.styleFault(fault, name)
    }
    const named = repaired.styles.filter(isNamedStyle)
    this.slugs = styleSlugs(named)
    for (const style of named) {
      const name = this.slugs.get(style.id) ?? ''
      this.classes.set(style.id, textStyleClass(name))
      report.styleName(style.name, name)
    }
    this.builtInClasses(repaired.styles.filter((style) => !isNamedStyle(style)))
  }

  // IDML's own styles are the base rather than text styles, so one applied directly keeps a plain class.
  private builtInClasses(styles: IdmlStyle[]): void {
    const taken = new Set<string>()
    for (const style of styles) {
      if (style.kind === 'object' || style.kind === 'table' || style.kind === 'cell') continue
      const prefix = style.kind === 'paragraph' ? 'idml-p-' : 'idml-c-'
      const base = `${prefix}${slug(style.name)}`
      let candidate = base
      let suffix = 2
      while (taken.has(candidate)) candidate = `${base}-${suffix++}`
      taken.add(candidate)
      this.classes.set(style.id, candidate)
    }
  }

  flattened(id: string | undefined, kind: IdmlStyle['kind']): Record<string, string> {
    return flattenedStyle([...this.byId.values()], id, kind)
  }

  private styleChain(id: string | undefined, kind: IdmlStyle['kind']): IdmlStyle[] {
    return styleChain([...this.byId.values()], id, kind)
  }

  styleClass(id: string | undefined, _kind: IdmlStyle['kind']): string | undefined {
    if (!id || id.includes('[None]') || id.includes('[No character style]')) return undefined
    const style = this.findStyle(id, _kind)
    const value = style ? this.classes.get(style.id) : undefined
    if (value && style) this.used.add(style.id)
    return value
  }

  overrideClass(
    values: Record<string, string>,
    base: Record<string, string>,
    directionValue: TextDirection,
    location: string,
    styleDirection?: TextDirection,
  ): string | undefined {
    let changed = Object.fromEntries(
      Object.entries(values).filter(([name, value]) => stylePropertyMapping(name)?.kind !== 'non-formatting' && value !== base[name]),
    )
    const resolved = { ...base, ...values }
    const resetShading =
      base.ParagraphShadingOn?.trim().toLowerCase() === 'true' && values.ParagraphShadingOn?.trim().toLowerCase() === 'false'
    changed = paragraphBoxOverrideProperties(changed, resolved, base)
    for (const name of reportableStyleProperties(changed, resolved)) {
      this.report.add(this.report.unsupportedOverrideProperties, name, location)
    }
    if (changed.AppliedFont !== undefined || changed.FontStyle !== undefined)
      this.report.font(resolved.AppliedFont, resolved.FontStyle, location)
    const cssProperties = Object.fromEntries(Object.entries(changed).filter(([name]) => consumesStyleProperty(name)))
    Object.assign(cssProperties, resolvedFontProperties(changed, resolved), resolvedCompositionProperties(changed, resolved))
    if (styleDirection && styleDirection !== directionValue) {
      for (const name of ['LeftIndent', 'RightIndent']) cssProperties[name] = base[name] ?? '0'
      for (const name of ['Justification']) {
        if (base[name] !== undefined && cssProperties[name] === undefined) cssProperties[name] = base[name]
      }
    }
    if (Object.keys(cssProperties).length === 0) return undefined
    const key = JSON.stringify(Object.entries(cssProperties).sort(([a], [b]) => a.localeCompare(b))) + directionValue + resetShading
    const found = this.overrides.get(key)
    if (found) return found.name
    const name = `idml-o-${this.nextOverride++}`
    this.overrides.set(key, { name, properties: cssProperties, direction: directionValue, location, resetShading })
    return name
  }

  cssOverrideClass(declarations: string): string | undefined {
    if (!declarations) return undefined
    const found = this.rawOverrides.get(declarations)
    if (found) return found.name
    const name = `idml-o-${this.nextOverride++}`
    this.rawOverrides.set(declarations, { name, declarations })
    return name
  }

  paragraphDirection(properties: Record<string, string>): TextDirection | undefined {
    return idmlDirection(properties.ParagraphDirection)
  }

  paragraphStyleDirection(properties: Record<string, string>): TextDirection {
    return this.paragraphDirection(properties) ?? this.bookDirection
  }

  language(value: string | undefined, location: string): string | undefined {
    if (!value) return undefined
    const known = LANGUAGES[value]
    if (!known) this.report.add(this.report.unsupportedLanguages, value, location)
    return known
  }

  rootLanguage(): string | undefined {
    const root = this.rootStyle('paragraph')
    return this.language(root?.properties.AppliedLanguage, root?.location ?? 'Resources/Styles.xml')
  }

  css(): string {
    return this.sheet().css
  }

  /** The named styles as text styles, and the CSS for what they cannot hold and for every other class. */
  sheet(): { css: string; textStyles: Record<string, TextStyle> } {
    const used = this.usedDeclarations()
    const named = this.splitNamedStyles(used)
    const rules = [...this.classRules(used, named), ...this.overrideRules()]
    const textStyles = Object.fromEntries([...named.values()].map(({ name, textStyle }) => [name, textStyle]))
    return { css: rules.join(''), textStyles }
  }

  private usedDeclarations(): Map<string, string[]> {
    const result = new Map<string, string[]>()
    for (const id of this.used) {
      const style = this.byId.get(id)
      if (!style) continue
      this.reportUnmappedStyleProperties(style)
      const values = this.flattened(id, style.kind)
      this.report.font(values['AppliedFont'], values['FontStyle'], style.location)
      const fonts: FontDeclarations = (family, face) => this.fontDeclarations(family, face, style.location)
      result.set(id, this.styleDeclarations(style, values, this.report, fonts))
    }
    return result
  }

  // A style nothing applies is kept whole, without asking the host for its font or reporting on it.
  private splitNamedStyles(used: ReadonlyMap<string, string[]>): Map<string, SplitStyle & { name: string }> {
    const unused: FontDeclarations = (family, face) => (this.fonts && family ? faceDeclarations(face) : [])
    const split = splitStyles(
      namedStyleFacts({
        styles: [...this.byId.values()],
        slugs: this.slugs,
        parents: this.parents,
        chain: (style) => this.styleChain(style.id, style.kind),
        declarations: (style) =>
          used.get(style.id) ?? this.styleDeclarations(style, this.flattened(style.id, style.kind), new ReportCollector(), unused),
      }),
    )
    return new Map(
      [...this.slugs].flatMap(([id, name]) => {
        const value = split.get(name)
        return value ? [[id, { ...value, name }] as const] : []
      }),
    )
  }

  // Applied styles come first, in the order they were applied.
  private classRules(used: ReadonlyMap<string, string[]>, named: ReadonlyMap<string, SplitStyle>): string[] {
    const css = new Map(used)
    for (const [id, split] of named) css.set(id, split.css)
    return [...css].flatMap(([id, declarations]) => {
      const name = this.classes.get(id)
      if (name === undefined || (declarations.length === 0 && named.has(id))) return []
      return [`.${name}{${declarations.join(';')}}`]
    })
  }

  private overrideRules(): string[] {
    const typed = [...this.overrides.values()].flatMap((value) => {
      const declarations = idmlDeclarations({
        ...value,
        values: value.properties,
        swatches: this.swatches,
        fonts: (family, face) => this.fontDeclarations(family, face, value.location),
        report: this.report,
        unsupported: this.report.unsupportedOverrideProperties,
      })
      return declarations.length > 0 ? [`.${value.name}{${declarations.join(';')}}`] : []
    })
    return [...typed, ...[...this.rawOverrides.values()].map((value) => `.${value.name}{${value.declarations}}`)]
  }

  private styleDeclarations(style: IdmlStyle, values: Record<string, string>, report: ReportCollector, fonts: FontDeclarations): string[] {
    return idmlDeclarations({
      values,
      direction: style.kind === 'paragraph' ? this.paragraphStyleDirection(values) : this.bookDirection,
      swatches: this.swatches,
      fonts,
      report,
      unsupported: report.unsupportedStyleProperties,
      location: style.location,
      resetShading: false,
    })
  }

  private fontDeclarations(family: string | undefined, style: string | undefined, location: string): string[] {
    return this.fonts?.declarations(family, style, location) ?? []
  }

  private findStyle(id: string | undefined, kind: IdmlStyle['kind']): IdmlStyle | undefined {
    return findStyle([...this.byId.values()], id, kind)
  }

  private rootStyle(kind: IdmlStyle['kind']): IdmlStyle | undefined {
    return rootStyle([...this.byId.values()], kind)
  }

  // Reports walk the styles as the file declares them, not the repaired ones: a cut chain copies its
  // ancestors' properties into one style, which would move their report entries and counts to it.
  private reportUnmappedStyleProperties(style: IdmlStyle): void {
    const root = rootStyle(this.source, style.kind)
    const resolved: Record<string, string> = {}
    for (const source of styleChain(this.source, style.id, style.kind)) {
      Object.assign(resolved, source.properties)
      for (const name of reportableStyleProperties(source.properties, resolved, source === root)) {
        const key = `${source.id}\u0000${name}`
        if (this.reportedStyleProperties.has(key)) continue
        this.reportedStyleProperties.add(key)
        this.report.add(this.report.unsupportedStyleProperties, name, source.location)
      }
    }
  }
}

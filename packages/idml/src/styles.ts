import type { TextDirection } from '@segnavia/format'
import { type Element, isTag } from 'domhandler'
import { compositionStyleDeclarations, resolvedCompositionProperties } from './composition-style.ts'
import type { FontMapper } from './fonts.ts'
import { paragraphBoxDeclarations } from './paragraph-box.ts'
import type { ReportCollector } from './report.ts'
import { consumesStyleProperty, STYLE_PROPERTY_MAPPINGS, stylePropertyMapping } from './style-mappings.ts'
import { reportableStyleProperties } from './style-property-report.ts'
import { resolveSwatchColor } from './swatch-color.ts'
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
  for (const kind of ['ParagraphStyle', 'CharacterStyle', 'ObjectStyle', 'TableStyle', 'CellStyle'] as const) {
    for (const element of roots.filter((candidate) => localName(candidate.name) === kind)) {
      const values = properties(element)
      const id = values.Self
      if (!id) continue
      result.push({
        id,
        name: values.Name ?? id.split('/').at(-1) ?? id,
        kind: STYLE_KINDS[kind],
        ...(values.BasedOn ? { basedOn: values.BasedOn } : {}),
        properties: Object.fromEntries(Object.entries(values).filter(([name]) => !['Self', 'Name', 'BasedOn'].includes(name))),
        location: `${part}#${id}`,
      })
    }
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

function findStyle(styles: IdmlStyle[], id: string | undefined, kind: IdmlStyle['kind']): IdmlStyle | undefined {
  if (!id) return undefined
  const exact = styles.find((style) => style.id === id)
  if (exact?.kind === kind) return exact
  return styles.find((style) => style.kind === kind && (style.name === id || style.id.endsWith(`/${id}`)))
}

function rootStyle(styles: IdmlStyle[], kind: IdmlStyle['kind']): IdmlStyle | undefined {
  return styles.find((style) => style.kind === kind && (style.name === rootName(kind) || style.id.endsWith(`/${rootName(kind)}`)))
}

export function styleChain(styles: IdmlStyle[], id: string | undefined, kind: IdmlStyle['kind']): IdmlStyle[] {
  const root = rootStyle(styles, kind)
  const chain: IdmlStyle[] = []
  const seen = new Set<string>()
  let current = findStyle(styles, id, kind)
  while (current && !seen.has(current.id)) {
    seen.add(current.id)
    chain.unshift(current)
    current = findStyle(styles, current.basedOn, kind)
  }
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

function hasCssMapping(names: Set<string>, css: string): boolean {
  return [...names].some((name) => {
    const mapping = stylePropertyMapping(name)
    return mapping?.kind === 'css' && mapping.css === css
  })
}

function textDeclarations(values: Record<string, string>, mapped: Set<string>, output: string[]): void {
  if (mapped.has('Capitalization') && values.Capitalization === 'SmallCaps') output.push('font-variant-caps:small-caps')
  if (mapped.has('Capitalization') && values.Capitalization === 'AllCaps') output.push('text-transform:uppercase')
  if (mapped.has('Underline') && (values.Underline === 'true' || values.Underline === 'Underline'))
    output.push('text-decoration-line:underline')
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
    this.byId = new Map(styles.map((style) => [style.id, style]))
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
    const rules: string[] = []
    for (const id of this.used) {
      const style = this.byId.get(id)
      const name = this.classes.get(id)
      if (!style || !name) continue
      const values = this.flattened(id, style.kind)
      this.reportUnmappedStyleProperties(style)
      this.report.font(values.AppliedFont, values.FontStyle, style.location)
      const dir = style.kind === 'paragraph' ? this.paragraphStyleDirection(values) : this.bookDirection
      const declarations = this.declarations(values, dir, style.location, this.report.unsupportedStyleProperties, false)
      rules.push(`.${name}{${declarations}}`)
    }
    for (const value of this.overrides.values()) {
      const declarations = this.declarations(
        value.properties,
        value.direction,
        value.location,
        this.report.unsupportedOverrideProperties,
        value.resetShading,
      )
      if (declarations) rules.push(`.${value.name}{${declarations}}`)
    }
    for (const value of this.rawOverrides.values()) rules.push(`.${value.name}{${value.declarations}}`)
    return rules.join('')
  }

  private declarations(
    values: Record<string, string>,
    dir: TextDirection,
    location: string,
    unsupported: Map<string, number>,
    resetShading: boolean,
  ): string {
    const output: string[] = []
    output.push(...(this.fonts?.declarations(values.AppliedFont, values.FontStyle, location) ?? []))
    const mapped = new Set(Object.keys(values).filter(consumesStyleProperty))
    const pt = (name: string, property: string) => {
      if (!mapped.has(name)) return
      const value = Number(values[name])
      if (Number.isFinite(value)) output.push(`${property}:${value}pt`)
    }
    pt('PointSize', 'font-size')
    if (mapped.has('Leading') && values.Leading === 'Auto') output.push(`line-height:${(Number(values.AutoLeading) || 120) / 100}`)
    else pt('Leading', 'line-height')
    const tracking = Number(values.Tracking)
    if (mapped.has('Tracking') && Number.isFinite(tracking)) output.push(`letter-spacing:${tracking / 1000}em`)
    pt('FirstLineIndent', 'text-indent')
    output.push(
      ...paragraphBoxDeclarations({
        values,
        mapped,
        resetShading,
        direction: dir,
        swatches: this.swatches,
        report: this.report,
        unsupported,
        location,
      }),
    )
    textDeclarations(values, mapped, output)
    output.push(...compositionStyleDeclarations({ values, mapped, report: this.report, unsupported, location }))
    if (mapped.has('Justification')) this.justification(values.Justification, dir, output, location, unsupported)
    if (hasCssMapping(mapped, 'keeps')) this.keeps(values, output)
    if (mapped.has('StartParagraph') && values.StartParagraph && values.StartParagraph !== 'Anywhere') {
      this.report.add(unsupported, `StartParagraph:${values.StartParagraph}`, location)
    }
    const color = mapped.has('FillColor') ? resolveSwatchColor(values.FillColor, this.swatches, this.report, location, 'text') : undefined
    if (color) output.push(`color:${color}`)
    return output.join(';')
  }

  private findStyle(id: string | undefined, kind: IdmlStyle['kind']): IdmlStyle | undefined {
    return findStyle([...this.byId.values()], id, kind)
  }

  private rootStyle(kind: IdmlStyle['kind']): IdmlStyle | undefined {
    return rootStyle([...this.byId.values()], kind)
  }

  private reportUnmappedStyleProperties(style: IdmlStyle): void {
    const root = this.rootStyle(style.kind)
    const resolved: Record<string, string> = {}
    for (const source of this.styleChain(style.id, style.kind)) {
      Object.assign(resolved, source.properties)
      for (const name of reportableStyleProperties(source.properties, resolved, source === root)) {
        const key = `${source.id}\u0000${name}`
        if (this.reportedStyleProperties.has(key)) continue
        this.reportedStyleProperties.add(key)
        this.report.add(this.report.unsupportedStyleProperties, name, source.location)
      }
    }
  }

  private justification(
    value: string | undefined,
    dir: TextDirection,
    output: string[],
    location: string,
    bucket: Map<string, number>,
  ): void {
    if (!value) return
    const side = (physical: 'left' | 'right') => (physical === (dir === 'rtl' ? 'right' : 'left') ? 'start' : 'end')
    if (value === 'LeftAlign' || value === 'RightAlign') output.push(`text-align:${side(value === 'LeftAlign' ? 'left' : 'right')}`)
    else if (value === 'CenterAlign') output.push('text-align:center')
    else if (value === 'FullyJustified') output.push('text-align:justify', 'text-align-last:justify')
    else if (value.endsWith('Justified')) {
      output.push('text-align:justify')
      if (value.startsWith('Left')) output.push(`text-align-last:${side('left')}`)
      else if (value.startsWith('Right')) output.push(`text-align-last:${side('right')}`)
      else if (value.startsWith('Center')) output.push('text-align-last:center')
    } else if (value === 'ToBindingSide' || value === 'AwayFromBindingSide') {
      this.report.add(bucket, `Justification:${value}`, location)
    }
  }

  private keeps(values: Record<string, string>, output: string[]): void {
    if ((Number(values.KeepWithNext) || 0) > 0) output.push('break-after:avoid')
    if (values.KeepLinesTogether === 'true' && values.KeepAllLinesTogether === 'true') output.push('break-inside:avoid')
    else if (values.KeepLinesTogether === 'true') {
      const first = Number(values.KeepFirstLines)
      const last = Number(values.KeepLastLines)
      if (Number.isInteger(first) && first > 0) output.push(`orphans:${first}`)
      if (Number.isInteger(last) && last > 0) output.push(`widows:${last}`)
    }
  }
}

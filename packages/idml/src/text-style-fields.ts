// Which of a style's declarations a text style can hold, and which stay as CSS.
import {
  COMPOSER_VALUES,
  HexColor,
  parseWordSpacing,
  serializeWordSpacing,
  TEXT_STYLE_PROPERTIES,
  TextStyle,
  type TextStyleKind,
} from '@segnavia/format'
import { boxProperties } from './style-mappings.ts'
import { BOX_FIELDS, dimension, type Field } from './text-style-box-fields.ts'

/** A field that says one declaration. */
function single(property: string, sources: readonly string[], read: (css: string) => unknown): Field {
  return {
    sources,
    read: (declarations) => {
      const css = declarations.get(property)
      const value = css === undefined ? undefined : read(css)
      return value === undefined ? undefined : { value, properties: [property] }
    },
  }
}

function number(css: string): number | undefined {
  return String(Number(css)) === css ? Number(css) : undefined
}

function oneOf<Value extends string>(values: readonly Value[]): (css: string) => Value | undefined {
  return (css) => values.find((value) => value === css)
}

const FACE = ['AppliedFont', 'FontStyle']

function spacing(side: 'Before' | 'After', edge: 'Top' | 'Bottom'): string[] {
  const box = [...boxProperties('paragraph-shading'), ...boxProperties('paragraph-border')]
  return [`Space${side}`, ...box.filter((name) => new RegExp(`(On|${edge}Offset)$`).test(name))]
}

function simple(name: keyof typeof TEXT_STYLE_PROPERTIES, sources: readonly string[], read: (css: string) => unknown): Field {
  return single(TEXT_STYLE_PROPERTIES[name].cssProperty, sources, read)
}

// `font-family` has no entry because an imported family is a font variable, and
// no `keepWithNext` entry is needed because it compiles to another declaration.
const FIELDS: Partial<Record<keyof typeof TEXT_STYLE_PROPERTIES, Field>> = {
  ...BOX_FIELDS,
  fontSize: simple('fontSize', ['PointSize'], dimension),
  lineHeight: simple('lineHeight', ['Leading', 'AutoLeading'], (css) => number(css) ?? dimension(css)),
  letterSpacing: simple('letterSpacing', ['Tracking'], dimension),
  indent: simple('indent', ['FirstLineIndent'], dimension),
  spaceBefore: simple('spaceBefore', spacing('Before', 'Top'), dimension),
  spaceAfter: simple('spaceAfter', spacing('After', 'Bottom'), dimension),
  fontWeight: simple('fontWeight', FACE, (css) => (/^[1-9]00$/.test(css) ? Number(css) : undefined)),
  fontStyle: simple('fontStyle', FACE, oneOf(['normal', 'italic'])),
  textTransform: simple('textTransform', ['Capitalization'], oneOf(['none', 'uppercase'])),
  fontVariantCaps: simple('fontVariantCaps', ['Capitalization'], oneOf(['normal', 'small-caps'])),
  color: simple('color', ['FillColor'], (css) => HexColor.safeParse(css).data),
  textAlign: simple('textAlign', ['Justification'], oneOf(['start', 'end', 'center', 'justify'])),
  textAlignLast: simple('textAlignLast', ['Justification'], oneOf(['start', 'end', 'center', 'justify'])),
  composer: simple('composer', ['Composer'], oneOf(COMPOSER_VALUES)),
  wordSpacing: simple('wordSpacing', ['MinimumWordSpacing', 'DesiredWordSpacing', 'MaximumWordSpacing'], (css) => {
    const parsed = parseWordSpacing(css)
    return parsed && serializeWordSpacing(parsed) === css ? parsed : undefined
  }),
  hyphenate: simple('hyphenate', ['Hyphenation'], (css) => (css === 'true' || css === 'false' ? css === 'true' : undefined)),
}

export interface StyleFacts {
  name: string
  kind: TextStyleKind
  basedOn?: string
  /** The IDML properties this style sets rather than inherits from `basedOn`. */
  own: ReadonlySet<string>
  /** Every declaration the style resolves to, inherited ones included. */
  declarations: readonly string[]
}

export interface SplitStyle {
  textStyle: TextStyle
  /** Resolved declarations the text style chain does not say. */
  css: string[]
}

interface Entry {
  facts: StyleFacts
  values: Map<string, string>
  children: Entry[]
  /** By field name, the declarations that field of the text style says. */
  held: Map<string, Map<string, string>>
}

const sets = (entry: Entry, field: Field): boolean => field.sources.some((source) => entry.facts.own.has(source))

// A child cannot remove what `basedOn` gives it, so a field is held only when
// every descendant declares its properties, and those inheriting it say the same.
function holdsFor(entry: Entry, field: Field, properties: readonly string[], expected: Entry | undefined): boolean {
  return entry.children.every((child) => {
    const inherited = sets(child, field) ? undefined : expected
    const declared = properties.every((property) => {
      const value = child.values.get(property)
      return value !== undefined && (!inherited || value === inherited.values.get(property))
    })
    return declared && holdsFor(child, field, properties, inherited)
  })
}

function textStyle(entry: Entry): TextStyle {
  const { kind, basedOn } = entry.facts
  const fields: Record<string, unknown> = {}
  for (const [name, fact] of Object.entries(TEXT_STYLE_PROPERTIES)) {
    const field = Object.entries(FIELDS).find(([candidate]) => candidate === name)?.[1]
    if (!field || !fact.kinds.some((allowed) => allowed === kind) || !sets(entry, field)) continue
    const read = field.read(entry.values)
    if (!read || !holdsFor(entry, field, read.properties, entry)) continue
    fields[name] = read.value
    entry.held.set(name, new Map(read.properties.map((property) => [property, entry.values.get(property) ?? ''])))
  }
  return TextStyle.parse({ kind, ...(basedOn === undefined ? {} : { basedOn }), ...fields })
}

export function splitStyles(styles: readonly StyleFacts[]): Map<string, SplitStyle> {
  const entries = new Map<string, Entry>()
  for (const facts of styles) {
    const values = new Map(
      facts.declarations.map((declaration) => {
        const colon = declaration.indexOf(':')
        return [declaration.slice(0, colon), declaration.slice(colon + 1)]
      }),
    )
    entries.set(facts.name, { facts, values, children: [], held: new Map() })
  }
  const parentOf = (entry: Entry) => (entry.facts.basedOn === undefined ? undefined : entries.get(entry.facts.basedOn))
  for (const entry of entries.values()) parentOf(entry)?.children.push(entry)
  const textStyles = new Map([...entries].map(([name, entry]) => [name, textStyle(entry)]))
  // A child's own field replaces its parent's whole, as the compiled chain does.
  const heldFields = (entry: Entry | undefined): Map<string, Map<string, string>> =>
    new Map<string, Map<string, string>>(entry ? [...heldFields(parentOf(entry)), ...entry.held] : [])
  return new Map(
    [...entries].map(([name, entry]) => {
      const held = new Map([...heldFields(entry).values()].flatMap((declarations) => [...declarations]))
      const css = [...entry.values]
        .filter(([property, value]) => held.get(property) !== value)
        .map(([property, value]) => `${property}:${value}`)
      return [name, { textStyle: textStyles.get(name) ?? textStyle(entry), css }]
    }),
  )
}

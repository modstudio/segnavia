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

interface Field {
  /** The IDML properties that decide this declaration. */
  sources: readonly string[]
  /** The field's value, or undefined when it cannot say exactly what the declaration says. */
  read: (css: string) => unknown
}

function dimension(css: string): { value: number; unit: 'pt' | 'em' } | undefined {
  const match = /^(-?[\d.]+)(pt|em)$/.exec(css)
  const value = Number(match?.[1])
  const unit = match?.[2] === 'em' ? 'em' : 'pt'
  return match && `${String(value)}${unit}` === css ? { value, unit } : undefined
}

function number(css: string): number | undefined {
  return String(Number(css)) === css ? Number(css) : undefined
}

function oneOf<Value extends string>(values: readonly Value[]): (css: string) => Value | undefined {
  return (css) => values.find((value) => value === css)
}

const FACE = ['AppliedFont', 'FontStyle']

// `font-family` has no entry because an imported family is a font variable, and
// no `keepWithNext` entry is needed because it compiles to another declaration.
const FIELDS: Partial<Record<keyof typeof TEXT_STYLE_PROPERTIES, Field>> = {
  fontSize: { sources: ['PointSize'], read: dimension },
  lineHeight: { sources: ['Leading', 'AutoLeading'], read: (css) => number(css) ?? dimension(css) },
  letterSpacing: { sources: ['Tracking'], read: dimension },
  indent: { sources: ['FirstLineIndent'], read: dimension },
  spaceBefore: { sources: ['SpaceBefore', 'ParagraphShadingOn', 'ParagraphShadingTopOffset'], read: dimension },
  spaceAfter: { sources: ['SpaceAfter', 'ParagraphShadingOn', 'ParagraphShadingBottomOffset'], read: dimension },
  fontWeight: {
    sources: FACE,
    read: (css) => (/^[1-9]00$/.test(css) ? Number(css) : undefined),
  },
  fontStyle: { sources: FACE, read: oneOf(['normal', 'italic']) },
  color: { sources: ['FillColor'], read: (css) => HexColor.safeParse(css).data },
  textAlign: { sources: ['Justification'], read: oneOf(['start', 'end', 'center', 'justify']) },
  composer: { sources: ['Composer'], read: oneOf(COMPOSER_VALUES) },
  wordSpacing: {
    sources: ['MinimumWordSpacing', 'DesiredWordSpacing', 'MaximumWordSpacing'],
    read: (css) => {
      const spacing = parseWordSpacing(css)
      return spacing && serializeWordSpacing(spacing) === css ? spacing : undefined
    },
  },
  hyphenate: {
    sources: ['Hyphenation'],
    read: (css) => (css === 'true' || css === 'false' ? css === 'true' : undefined),
  },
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
  held: Map<string, string>
}

const sets = (entry: Entry, field: Field): boolean => field.sources.some((source) => entry.facts.own.has(source))

// A child cannot remove what `basedOn` gives it, so a field is held only when
// every descendant declares the property, and those inheriting it say the same.
function holdsFor(entry: Entry, field: Field, property: string, expected: string | undefined): boolean {
  return entry.children.every((child) => {
    const value = child.values.get(property)
    const inherited = expected !== undefined && !sets(child, field)
    if (value === undefined || (inherited && value !== expected)) return false
    return holdsFor(child, field, property, inherited ? expected : undefined)
  })
}

function textStyle(entry: Entry): TextStyle {
  const { kind, basedOn } = entry.facts
  const fields: Record<string, unknown> = {}
  for (const [name, fact] of Object.entries(TEXT_STYLE_PROPERTIES)) {
    const field = Object.entries(FIELDS).find(([candidate]) => candidate === name)?.[1]
    const css = entry.values.get(fact.cssProperty)
    if (!field || css === undefined || !fact.kinds.some((allowed) => allowed === kind) || !sets(entry, field)) continue
    const value = field.read(css)
    if (value === undefined || !holdsFor(entry, field, fact.cssProperty, css)) continue
    fields[name] = value
    entry.held.set(fact.cssProperty, css)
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
  const heldValue = (entry: Entry | undefined, property: string): string | undefined =>
    entry && (entry.held.get(property) ?? heldValue(parentOf(entry), property))
  return new Map(
    [...entries].map(([name, entry]) => {
      const css = [...entry.values]
        .filter(([property, value]) => heldValue(entry, property) !== value)
        .map(([property, value]) => `${property}:${value}`)
      return [name, { textStyle: textStyles.get(name) ?? textStyle(entry), css }]
    }),
  )
}

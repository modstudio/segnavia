// The named paragraph and character styles of a file, as the facts a text style is split from.

import type { StyleFacts } from './text-style-fields.ts'
import type { IdmlStyle } from './types.ts'

interface NamedStyleInput {
  styles: readonly IdmlStyle[]
  /** Text style name by style id, for named styles only. */
  slugs: ReadonlyMap<string, string>
  parents: ReadonlyMap<string, string>
  chain: (style: IdmlStyle) => IdmlStyle[]
  declarations: (style: IdmlStyle) => readonly string[]
}

export function namedStyleFacts({ styles, slugs, parents, chain, declarations }: NamedStyleInput): StyleFacts[] {
  return styles.flatMap((style) => {
    const name = slugs.get(style.id)
    if (name === undefined || (style.kind !== 'paragraph' && style.kind !== 'character')) return []
    const inherited = chain(style)
    const parent = parents.get(style.id)
    const own = inherited.slice(inherited.findIndex((entry) => entry.id === parent) + 1)
    const basedOn = parent === undefined ? undefined : slugs.get(parent)
    return [
      {
        name,
        kind: style.kind,
        ...(basedOn === undefined ? {} : { basedOn }),
        own: new Set(own.flatMap((entry) => Object.keys(entry.properties))),
        declarations: declarations(style),
      },
    ]
  })
}

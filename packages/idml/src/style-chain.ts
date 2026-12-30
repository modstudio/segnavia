// The one walk up IDML's BasedOn links.
import type { IdmlStyle } from './types.ts'

export function findStyle(styles: readonly IdmlStyle[], id: string | undefined, kind: IdmlStyle['kind']): IdmlStyle | undefined {
  if (!id) return undefined
  const exact = styles.find((style) => style.id === id)
  if (exact?.kind === kind) return exact
  return styles.find((style) => style.kind === kind && (style.name === id || style.id.endsWith(`/${id}`)))
}

/** The styles each BasedOn link reaches, nearest first, ending before one repeats. A cycle includes the starting style. */
export function ancestors(styles: readonly IdmlStyle[], style: IdmlStyle): IdmlStyle[] {
  const found: IdmlStyle[] = []
  let current = findStyle(styles, style.basedOn, style.kind)
  while (current && !found.includes(current)) {
    found.push(current)
    current = findStyle(styles, current.basedOn, style.kind)
  }
  return found
}

/** A style and what it is based on, farthest first, so later properties win. */
export function basedOnChain(styles: readonly IdmlStyle[], style: IdmlStyle): IdmlStyle[] {
  return [style, ...ancestors(styles, style).filter((entry) => entry !== style)].reverse()
}

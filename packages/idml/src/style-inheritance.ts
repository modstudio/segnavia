// A style sheet refuses an unknown parent, a cycle and a chain deeper than its
// limit, so faulty IDML inheritance is repaired here and named for the report.
import type { IdmlStyle } from './types.ts'

const MAX_BASED_ON_LINKS = 8

export function findStyle(styles: readonly IdmlStyle[], id: string | undefined, kind: IdmlStyle['kind']): IdmlStyle | undefined {
  if (!id) return undefined
  const exact = styles.find((style) => style.id === id)
  if (exact?.kind === kind) return exact
  return styles.find((style) => style.kind === kind && (style.name === id || style.id.endsWith(`/${id}`)))
}

function isBuiltInReference(value: string): boolean {
  return value.includes('$ID/')
}

/** A paragraph or character style the designer named, as opposed to one of IDML's own. */
export function isNamedStyle(style: IdmlStyle): boolean {
  if (style.kind !== 'paragraph' && style.kind !== 'character') return false
  return !isBuiltInReference(style.name) && !isBuiltInReference(style.id)
}

export interface StyleInheritanceFaults {
  unknownParent: string[]
  cycle: string[]
  depth: string[]
}

export interface RepairedInheritance {
  styles: IdmlStyle[]
  /** Each named style's nearest named ancestor, by style id. */
  parents: Map<string, string>
  faults: StyleInheritanceFaults
}

function withoutParent(style: IdmlStyle): IdmlStyle {
  const result = { ...style }
  delete result.basedOn
  return result
}

function namedAncestor(styles: readonly IdmlStyle[], style: IdmlStyle): IdmlStyle | undefined {
  const seen = new Set([style])
  let current = findStyle(styles, style.basedOn, style.kind)
  while (current && !isNamedStyle(current) && !seen.has(current)) {
    seen.add(current)
    current = findStyle(styles, current.basedOn, style.kind)
  }
  return current && isNamedStyle(current) ? current : undefined
}

function inheritedProperties(styles: readonly IdmlStyle[], style: IdmlStyle): Record<string, string> {
  const chain: IdmlStyle[] = []
  let current: IdmlStyle | undefined = style
  while (current && !chain.includes(current)) {
    chain.unshift(current)
    current = findStyle(styles, current.basedOn, style.kind)
  }
  return chain.reduce<Record<string, string>>((values, entry) => Object.assign(values, entry.properties), {})
}

class Repair {
  readonly styles: IdmlStyle[]
  readonly parents = new Map<string, string>()
  readonly faults: StyleInheritanceFaults = { unknownParent: [], cycle: [], depth: [] }
  private readonly depths = new Map<string, number>()

  constructor(styles: readonly IdmlStyle[]) {
    this.styles = [...styles]
  }

  private replace(previous: IdmlStyle, next: IdmlStyle): void {
    this.styles[this.styles.indexOf(previous)] = next
  }

  private named(): IdmlStyle[] {
    return this.styles.filter(isNamedStyle)
  }

  unknownParents(): void {
    for (const style of this.named()) {
      if (!style.basedOn || isBuiltInReference(style.basedOn) || findStyle(this.styles, style.basedOn, style.kind)) continue
      this.faults.unknownParent.push(style.name)
      this.replace(style, withoutParent(style))
    }
  }

  // Links are accepted in file order; the one that would close a cycle is dropped.
  cycles(): void {
    for (const style of this.named()) {
      const parent = namedAncestor(this.styles, style)
      if (!parent) continue
      const path = [parent.id]
      for (let next = this.parents.get(parent.id); next; next = this.parents.get(next)) path.push(next)
      if (parent.id !== style.id && !path.includes(style.id)) {
        this.parents.set(style.id, parent.id)
        continue
      }
      const members = new Set([style.id, ...path])
      this.faults.cycle.push(...this.styles.filter((entry) => members.has(entry.id)).map((entry) => entry.name))
      this.replace(style, withoutParent(style))
    }
  }

  // The first style past the limit keeps what it inherited as its own.
  depth(id: string): number {
    const known = this.depths.get(id)
    if (known !== undefined) return known
    const parent = this.parents.get(id)
    let depth = parent === undefined ? 0 : this.depth(parent) + 1
    const style = depth > MAX_BASED_ON_LINKS ? this.styles.find((entry) => entry.id === id) : undefined
    if (style) {
      this.faults.depth.push(style.name)
      this.replace(style, { ...withoutParent(style), properties: inheritedProperties(this.styles, style) })
      this.parents.delete(id)
      depth = 0
    }
    this.depths.set(id, depth)
    return depth
  }
}

export function repairInheritance(source: readonly IdmlStyle[]): RepairedInheritance {
  const repair = new Repair(source)
  repair.unknownParents()
  repair.cycles()
  for (const id of [...repair.parents.keys()]) repair.depth(id)
  return { styles: repair.styles, parents: repair.parents, faults: repair.faults }
}

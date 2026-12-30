// Maps conditions and the layers that are hidden or do not print onto the document's conditions and editions.
// Content carries a condition by name; an edition says which names it shows.
import { CONDITION_ATTRIBUTE, type DocumentInput } from '@segnavia/format'
import type { IdmlModel } from './model.ts'
import type { ReportCollector } from './report.ts'
import type { IdmlConditional, IdmlPageItem } from './types.ts'

/** The edition that shows what the file showed when it was exported. */
const AS_EXPORTED = 'as-exported'

export function conditionAttributes(names: readonly string[]): Record<string, string> {
  return names.length > 0 ? { [CONDITION_ATTRIBUTE]: names.join(' ') } : {}
}

/** Markup shown only under one of the named conditions, or as it is where none is named. */
export function conditionedHtml(html: string, names: readonly string[], element: 'div' | 'span' = 'div'): string {
  if (names.length === 0) return html
  const value = names.join(' ').replaceAll('&', '&amp;').replaceAll('"', '&quot;')
  return `<${element} ${CONDITION_ATTRIBUTE}="${value}">${html}</${element}>`
}

// Names are unique, and the library's own prefix is not the file's to use.
function unique(wanted: string, taken: Set<string>): string {
  const base = wanted.startsWith('segnavia:') ? `idml-${wanted}` : wanted
  let name = base
  for (let suffix = 2; taken.has(name); suffix++) name = `${base}-${String(suffix)}`
  taken.add(name)
  return name
}

// A reference may percent-encode the spaces of a name. A malformed escape is read as written.
function decoded(reference: string): string {
  try {
    return decodeURIComponent(reference)
  } catch {
    return reference
  }
}

const conditionName = (reference: string): string => reference.replace(/^Condition\//, '')

interface Definition {
  name: string
  label: string
  visible: boolean
}

export class ConditionMapper {
  private readonly conditions = new Map<string, Definition>()
  private readonly hiddenLayers = new Map<string, Definition>()
  private readonly source: IdmlConditional
  private readonly report: ReportCollector

  constructor(source: IdmlConditional | undefined, report: ReportCollector) {
    this.source = source ?? { conditions: [], conditionSets: [], layers: [] }
    this.report = report
    const taken = new Set<string>()
    // A marker in HTML lists names between spaces, so a name holds none; the label keeps the file's.
    const define = (label: string, prefix: string, visible: boolean): Definition => ({
      name: unique(`${prefix}${label.trim().replace(/\s+/g, '-')}`, taken),
      label,
      visible,
    })
    for (const { id, name, visible } of this.source.conditions) this.conditions.set(id, define(name, '', visible))
    // A layer that does not print is left out of the edition as a hidden one is.
    for (const { id, name, visible, printable } of this.source.layers) {
      if (!visible || !printable) this.hiddenLayers.set(id, define(name, 'layer:', false))
    }
  }

  /**
   * The conditions an `AppliedConditions` value names. Text that applies one the file does not define
   * is shown, so it takes none.
   */
  applied(value: string | undefined, location: string): string[] {
    const found = (value?.split(/\s+/) ?? []).filter(Boolean).map((token) => this.condition(token, location))
    return found.every((name) => name !== undefined) ? found : []
  }

  // The name a reference's condition takes, reporting a reference the file does not define.
  private condition(reference: string, location: string): string | undefined {
    const id = decoded(reference)
    const found = this.conditions.get(id)
    if (!found) this.report.unknownCondition(conditionName(id), location)
    return found?.name
  }

  layer(id: string | undefined): string[] {
    const found = id === undefined ? undefined : this.hiddenLayers.get(id)
    return found ? [found.name] : []
  }

  /** The conditions a whole story is shown under, given the frames that hold it. */
  story(id: string, frames: readonly { layer?: string }[]): string[] {
    const held = frames.map((frame) => this.layer(frame.layer))
    const hidden = held.filter((names) => names.length > 0).length
    if (hidden === 0) return []
    // A flow cannot be hidden in part, so a story that also has a shown frame stays shown.
    if (hidden < held.length) {
      this.report.unmappedFeature('hiddenLayerFrame', id)
      return []
    }
    return [...new Set(held.flat())]
  }

  /** Lists every layer, and the hidden items, which have no condition to carry them. */
  reportItems(items: readonly IdmlPageItem[]): void {
    for (const { id, name, visible, printable } of this.source.layers) {
      const condition = this.hiddenLayers.get(id)?.name
      const count = items.filter((item) => item.layer === id).length
      this.report.layers.push({ name, visible, printable, items: count, ...(condition ? { condition } : {}) })
    }
    for (const item of items) if (item.hidden) this.report.unmappedFeature('hiddenItem', item.location)
  }

  definitions(): Pick<DocumentInput, 'conditions' | 'editions' | 'defaultEdition'> {
    const sets = this.setEditions()
    const all = [...this.conditions.values(), ...this.hiddenLayers.values()]
    if (all.length === 0) return {}
    const shown = all.filter((condition) => condition.visible).map((condition) => condition.name)
    return {
      conditions: all.map(({ name, label }) => ({ type: 'condition' as const, name, ...(name === label ? {} : { label }) })),
      editions: [{ type: 'edition', name: AS_EXPORTED, conditions: shown }, ...sets],
      defaultEdition: AS_EXPORTED,
    }
  }

  // A set that names no condition of the file would be an edition that selects nothing.
  private setEditions(): NonNullable<DocumentInput['editions']> {
    const taken = new Set<string>([AS_EXPORTED])
    return this.source.conditionSets.flatMap((set) => {
      const entries = set.conditions.flatMap(({ id, visible }) => {
        const name = this.condition(id, set.id)
        return name === undefined ? [] : [{ name, visible }]
      })
      if (entries.length === 0) {
        this.report.unmappedFeature('conditionSet', set.name)
        return []
      }
      const conditions = entries.filter((entry) => entry.visible).map((entry) => entry.name)
      return [{ type: 'edition' as const, name: unique(set.name, taken), conditions }]
    })
  }
}

/** The file's conditions, with every layer and switched-off item listed in the report. */
export function documentConditions(model: IdmlModel, report: ReportCollector): ConditionMapper {
  const mapper = new ConditionMapper(model.conditional, report)
  const anchored = (model.anchoredFrames ?? []).map((frame) => ({ hidden: false, ...frame }))
  mapper.reportItems([...(model.items ?? []), ...anchored])
  return mapper
}

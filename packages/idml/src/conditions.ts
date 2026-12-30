// Maps conditions and hidden layers onto the document's conditions and editions.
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
    for (const { id, name, visible } of this.source.layers) {
      if (!visible) this.hiddenLayers.set(id, define(name, 'layer:', false))
    }
  }

  /**
   * The conditions an `AppliedConditions` value names. Text that applies one the file does not define
   * is shown, so it takes none.
   */
  applied(value: string | undefined, location: string): string[] {
    // References are separated by spaces, which a condition's own name may also hold.
    const references = value?.trim() ? value.trim().split(/\s+(?=Condition\/)/) : []
    const names: string[] = []
    let unknown = false
    for (const reference of references) {
      const found = this.conditions.get(reference)
      if (found) names.push(found.name)
      else {
        unknown = true
        this.report.unknownCondition(reference.replace(/^Condition\//, ''), location)
      }
    }
    return unknown ? [] : names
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
    const all = [...this.conditions.values(), ...this.hiddenLayers.values()]
    if (all.length === 0) return {}
    const taken = new Set<string>([AS_EXPORTED])
    const sets = this.source.conditionSets.map((set) => ({
      type: 'edition' as const,
      name: unique(set.name, taken),
      conditions: set.conditions.flatMap(({ id, visible }) => {
        const found = this.conditions.get(id)
        if (!found) this.report.unknownCondition(id.replace(/^Condition\//, ''), set.id)
        return found && visible ? [found.name] : []
      }),
    }))
    const shown = all.filter((condition) => condition.visible).map((condition) => condition.name)
    return {
      conditions: all.map(({ name, label }) => ({ type: 'condition' as const, name, ...(name === label ? {} : { label }) })),
      editions: [{ type: 'edition', name: AS_EXPORTED, conditions: shown }, ...sets],
      defaultEdition: AS_EXPORTED,
    }
  }
}

/** The file's conditions, with every layer and hidden item listed in the report. */
export function documentConditions(model: IdmlModel, report: ReportCollector): ConditionMapper {
  const mapper = new ConditionMapper(model.conditional, report)
  const anchored = (model.anchoredFrames ?? []).map((frame) => ({ hidden: false, ...frame }))
  mapper.reportItems([...(model.items ?? []), ...anchored])
  return mapper
}

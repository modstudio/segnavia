export type WindowTrimAction = 'keep' | 'recurse' | 'stub'

export interface WindowTrimFacts {
  overlaps: boolean
  hasElementChildren: boolean
  holdsInlineContent: boolean
  preserveWhole: boolean
}

export function windowTrimAction(facts: WindowTrimFacts): WindowTrimAction {
  if (!facts.overlaps) return 'stub'
  if (!facts.hasElementChildren || facts.holdsInlineContent || facts.preserveWhole) return 'keep'
  return 'recurse'
}

export interface WindowTrimStyleFacts {
  tag: string
  display: string
  columnCount: string
  columnWidth: string
  transform: string
  translate: string
  rotate: string
  scale: string
}

export interface WindowTrimGeneratedStyleFacts {
  counterReset: string
  counterSet: string
  counterIncrement: string
  content: string
}

export interface WindowTrimExtent {
  top: number
  bottom: number
}

export function windowTrimPreservesWhole(facts: WindowTrimStyleFacts): boolean {
  if (/^(table|thead|tbody|tfoot|tr|td|th|caption|col|colgroup)$/.test(facts.tag)) return true
  if (facts.display.startsWith('table') || facts.display.startsWith('inline-')) return true
  if (facts.display.includes('flex') || facts.display.includes('grid')) return true
  if (facts.columnCount !== 'auto' && facts.columnCount !== '1') return true
  if (facts.columnWidth !== 'auto') return true
  return [facts.transform, facts.translate, facts.rotate, facts.scale].some((value) => value !== 'none')
}

export function windowTrimDrivesCounterOrQuote(facts: WindowTrimGeneratedStyleFacts): boolean {
  const counter = `${facts.counterReset} ${facts.counterSet} ${facts.counterIncrement}`
  if (counter.replaceAll('none', '').trim()) return true
  return /(?:^|\s)(?:open-quote|close-quote|no-open-quote|no-close-quote)(?:\s|$)/.test(facts.content)
}

export function windowTrimExtent(own: WindowTrimExtent | undefined, children: readonly (WindowTrimExtent | undefined)[]): WindowTrimExtent {
  let top = own?.top ?? Number.POSITIVE_INFINITY
  let bottom = own?.bottom ?? Number.NEGATIVE_INFINITY
  for (const child of children) {
    if (!child) continue
    top = Math.min(top, child.top)
    bottom = Math.max(bottom, child.bottom)
  }
  return {
    top: Number.isFinite(top) ? top : 0,
    bottom: Number.isFinite(bottom) ? bottom : 0,
  }
}

export function trimSelectorParts(selector: string): string[] {
  const parts: string[] = []
  let start = 0
  let depth = 0
  for (let index = 0; index < selector.length; index += 1) {
    const character = selector[index]
    if (character === '(' || character === '[') depth += 1
    if (character === ')' || character === ']') depth -= 1
    if (character === ',' && depth === 0) {
      parts.push(selector.slice(start, index))
      start = index + 1
    }
  }
  parts.push(selector.slice(start))
  return parts
}

export function trimSelectorSubject(selector: string): string | undefined {
  const subject = selector.replace(/::(?:before|after|first-letter|first-line|marker|selection)\b/g, '')
  return subject.includes('::') ? undefined : subject
}

export function trimSensitiveSelectorAffectsFlow(selector: string, matches: (selector: string) => boolean): boolean {
  for (const part of trimSelectorParts(selector)) {
    if (!/:has\s*\(|:empty\b/.test(part)) continue
    const subject = trimSelectorSubject(part)
    if (!subject) return true
    try {
      if (matches(subject)) return true
    } catch {
      return true
    }
  }
  return false
}

export interface OrderedListFacts {
  ordered: boolean
  start: number | undefined
  reversed: boolean
  values: readonly (number | undefined)[]
  item: number
}

export function trimListInteger(value: string, fallback: number): number {
  const parsed = /^\s*([+-]?\d+)/.exec(value)
  return parsed?.[1] === undefined ? fallback : Number(parsed[1])
}

export function trimmedListOrdinal(facts: OrderedListFacts): number | undefined {
  if (!facts.ordered) return undefined
  if (facts.item < 0 || facts.item >= facts.values.length) return undefined
  let ordinal = facts.start ?? (facts.reversed ? facts.values.length : 1)
  const step = facts.reversed ? -1 : 1
  for (let index = 0; index <= facts.item; index += 1) {
    ordinal = facts.values[index] ?? ordinal
    if (index === facts.item) return ordinal
    ordinal += step
  }
  return undefined
}

export function separatedTrimmedContent(actions: readonly WindowTrimAction[]): boolean {
  const first = actions.findIndex((action) => action !== 'stub')
  let last = -1
  for (let index = actions.length - 1; index >= 0; index -= 1) {
    if (actions[index] === 'stub') continue
    last = index
    break
  }
  return first >= 0 && actions.slice(first, last + 1).includes('stub')
}

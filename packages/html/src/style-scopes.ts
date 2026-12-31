import { flattenTextStyle, type MergedStyleSheet, type TextStyle } from '@segnavia/format'
import { type Element, isTag } from 'domhandler'
import { type Language, languageEntries } from './language-phrases.ts'
import { styleSetAttribute, textStyleClass } from './style-names.ts'

// Each generated section root owns its descendants, even after a continuation
// becomes a sibling of the preceding section's blocks.
export function groupedNodes(nodes: Element[]): Map<string, Element[]> {
  const groups = new Map<string, Element[]>()
  const owners = new Map<Element, string>()
  for (const node of nodes) {
    const inherited = node.parent && isTag(node.parent) ? owners.get(node.parent) : undefined
    const name = node.attribs[styleSetAttribute] ?? inherited ?? ''
    owners.set(node, name)
    const group = groups.get(name) ?? []
    group.push(node)
    groups.set(name, group)
  }
  return groups
}

export interface LanguageEntries {
  kind: TextStyle['kind']
  name: string
  entries: Language[]
  paired: boolean
}

export function languageStyles(sheet: MergedStyleSheet): Map<string, LanguageEntries> {
  const result = new Map<string, LanguageEntries>()
  const styles = sheet.textStyles
  for (const [name, entry] of Object.entries(styles)) {
    const style: TextStyle = flattenTextStyle(entry.value, (parent) => styles[parent]?.value)
    if (!style.languages) continue
    const entries = languageEntries(style)
    if (entries.length) result.set(textStyleClass(name), { kind: style.kind, name, entries, paired: style.surroundingMarks === 'phrase' })
  }
  return result
}

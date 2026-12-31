import type { z } from 'zod'
import { type BookDivisions, type BookItem, isPart } from './book-section.ts'
import { defined } from './closed-object.ts'
import type { DocumentShapeValue } from './document.ts'
import type { DocumentNode, PartNode, SectionNode } from './document-nodes.ts'
import type { Counters } from './numbering.ts'
import { type MergedStyleSheet, mergeStyleSheets, validateMergedStyles } from './style-merge.ts'
import { type Brand, flattenTextStyle, type StyleSets, type StyleSheet, TextStyle } from './style-sheet.ts'

export interface StyleSetSource {
  style?: StyleSheet | undefined
  styleSets?: StyleSets | undefined
  brand?: Brand | undefined
  brandName?: string | undefined
}

function overlay(sheet: MergedStyleSheet, name: string, changes: StyleSets[string]): MergedStyleSheet {
  const textStyles = { ...sheet.textStyles }
  for (const [key, patch] of Object.entries(changes)) {
    const path = `styleSets.${name}.${key}`
    const original = Object.hasOwn(sheet.textStyles, key) ? sheet.textStyles[key] : undefined
    if (!original)
      throw new Error(`${path} names an unknown text style. Declare it in textStyles or remove the override to clear this refusal.`)
    if (patch.kind !== undefined && patch.kind !== original.value.kind)
      throw new Error(`${path} must be a ${original.value.kind} style. Match its kind or omit kind to clear this refusal.`)
    const parsed = TextStyle.safeParse({ ...original.value, ...defined(patch) })
    if (!parsed.success) throw new Error(`${path} ${parsed.error.message}`)
    textStyles[key] = { origin: 'document', value: parsed.data }
  }
  const merged = validateMergedStyles({ ...sheet, textStyles })
  if (!merged.ok) throw new Error(`styleSets.${name}.${merged.refusal}`)
  return merged.sheet
}

export function styleSetSheets(source: StyleSetSource): Map<string, MergedStyleSheet> {
  const merged = mergeStyleSheets(source.brand, source.style ?? {})
  if (!merged.ok) throw new Error(merged.refusal)
  return styleSetViews(merged.sheet, source.styleSets)
}

export function styleSetViews(sheet: MergedStyleSheet, styleSets?: StyleSets): Map<string, MergedStyleSheet> {
  const sheets = new Map([['', sheet]])
  for (const [name, changes] of Object.entries(styleSets ?? {})) {
    sheets.set(name, overlay(sheet, name, changes))
  }
  return sheets
}

function unknownSet(name: string): string {
  return `Unknown style set ${JSON.stringify(name)}. Declare it in styleSets or remove styleSet to clear this refusal.`
}

export function refineStyleSets(
  source: StyleSetSource,
  selections: Iterable<{ styleSet?: string | undefined }>,
  ctx: z.RefinementCtx,
): void {
  for (const { styleSet } of selections) {
    if (styleSet !== undefined && !Object.hasOwn(source.styleSets ?? {}, styleSet))
      ctx.addIssue({ code: 'custom', path: ['styleSet'], message: unknownSet(styleSet) })
  }
  if (!source.styleSets || (source.brandName !== undefined && !source.brand)) return
  try {
    styleSetSheets(source)
  } catch (error) {
    ctx.addIssue({ code: 'custom', path: ['styleSets'], message: String(error) })
  }
}

function* styleSelections(items: BookItem[]): Generator<{ styleSet?: string | undefined }> {
  for (const item of items) {
    if ('styleSet' in item) yield item
    if (isPart(item)) yield* styleSelections(item.children)
  }
}

export function counterStyleIssues(source: StyleSetSource, counters?: Counters): { path: string[]; message: string }[] {
  if (source.brandName !== undefined && !source.brand) return []
  const styled = Object.entries(counters ?? {}).filter(([, counter]) => counter.style !== undefined)
  if (!styled.length) return []
  const merged = mergeStyleSheets(source.brand, source.style ?? {})
  if (!merged.ok) return [{ path: ['style'], message: merged.refusal }]
  return styled.flatMap(([name, { style }]) => {
    if (style && merged.sheet.textStyles[style]?.value.kind === 'character') return []
    return [
      {
        path: ['counters', name, 'style'],
        message: `Counter ${name} needs a character style. Use an existing character style or remove style to clear this refusal.`,
      },
    ]
  })
}

export function refineBookStyleSets(book: BookDivisions & StyleSetSource, ctx: z.RefinementCtx): void {
  refineStyleSets(book, styleSelections([...book.frontMatter, ...book.body, ...book.endMatter]), ctx)
}

function selection(nodes: DocumentNode[], target: SectionNode | PartNode, inherited?: string): string | undefined {
  for (const node of nodes) {
    const current = 'styleSet' in node ? (node.styleSet ?? inherited) : inherited
    if (node === target) return current ?? ''
    if ('children' in node && node.children) {
      const result = selection(node.children, target, current)
      if (result !== undefined) return result
    }
  }
  return undefined
}

export function resolveSectionStyles(document: DocumentShapeValue, section: SectionNode | PartNode, brand?: Brand): MergedStyleSheet {
  const name = selection(document.children, section)
  if (name === undefined) throw new Error('Pass a section or part from this document to clear this refusal.')
  if (document.brand && !brand) throw new Error('Supply the named brand to clear this refusal.')
  const sheet = styleSetSheets({ style: document.style, styleSets: document.styleSets, brand }).get(name)
  if (!sheet) throw new Error(unknownSet(name))
  const textStyles = Object.fromEntries(
    Object.entries(sheet.textStyles).map(([key, entry]) => [
      key,
      { ...entry, value: flattenTextStyle(entry.value, (parent) => sheet.textStyles[parent]?.value) },
    ]),
  )
  return { ...sheet, textStyles }
}

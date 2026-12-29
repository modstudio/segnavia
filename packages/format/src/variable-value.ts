import { formatNumber } from './numbering.ts'
import type { Variable } from './variable.ts'
import { STANDARD_META_FIELD_READERS, type VariableDocumentFacts } from './variable-document-facts.ts'

export interface VariablePageFacts {
  folio?: string | null | undefined
  documentFolio?: string | null | undefined
  numberingTotal: string
  documentTotal: string
  recordIndex?: number | undefined
  recordCount?: number | undefined
  recordFolio?: string | undefined
  recordTotal?: string | undefined
  kavana?: string | undefined
  sectionTitle?: string | undefined
  chapterNumber?: string | undefined
  partTitles?: Record<string, string> | undefined
  partNumbers?: Record<string, string> | undefined
  document?: VariableDocumentFacts | undefined
}

export function textVariableValue(variable: Extract<Variable, { kind: 'text' }>, facts: VariablePageFacts): string {
  if (variable.from === 'kavana') return facts.kavana ?? ''
  if (variable.from === 'section-title') return facts.sectionTitle ?? ''
  if (variable.from === 'chapter-number') return facts.chapterNumber ?? ''
  if (variable.from === 'part-title' || variable.from === 'part-number') {
    const values = variable.from === 'part-title' ? facts.partTitles : facts.partNumbers
    return values !== undefined && Object.hasOwn(values, variable.part) ? (values[variable.part] ?? '') : ''
  }
  return ''
}

export function metaVariableValue(variable: Extract<Variable, { kind: 'meta' }>, document: VariableDocumentFacts | undefined): string {
  const metadata = document?.metadata
  if (!metadata) return ''
  const reader = Object.entries(STANDARD_META_FIELD_READERS).find(([field]) => field === variable.field)?.[1]
  if (reader !== undefined) return reader(metadata, document.lang)
  return metadata.extra?.[variable.field] ?? ''
}

export function variableValue(variable: Variable, facts: VariablePageFacts): string {
  if (variable.kind === 'text') return textVariableValue(variable, facts)
  if (variable.kind === 'meta') return metaVariableValue(variable, facts.document)
  if (variable.kind === 'record') {
    const value = variable.value === 'index' ? facts.recordIndex : facts.recordCount
    return value === undefined ? '' : formatNumber(value, variable.system ?? 'arabic')
  }
  if (variable.kind === 'folio') {
    if (variable.of === 'numbering') return facts.folio ?? ''
    if (variable.of === 'document') return facts.documentFolio ?? ''
    return facts.recordFolio ?? ''
  }
  if (variable.of === 'numbering') return facts.numberingTotal
  if (variable.of === 'document') return facts.documentTotal
  return facts.recordTotal ?? ''
}

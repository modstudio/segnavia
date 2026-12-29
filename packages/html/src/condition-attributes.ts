import type { SourceAttributeFamily } from './source-attributes.ts'

export const CONDITION_ATTRIBUTE = 'data-segnavia-condition'

export const EXCEPT_ATTRIBUTE = 'data-segnavia-condition-except'
export const MARKED_ATTRIBUTE = 'data-segnavia-marked'
export const LABEL_ATTRIBUTE = 'data-segnavia-label'

export function conditionNames(value: string): string[] {
  return value.trim() === '' ? [] : value.trim().split(/\s+/)
}

export const CONDITION_ATTRIBUTE_FAMILY: SourceAttributeFamily = {
  name: 'condition',
  subjectAttributes: [],
  issues: () => [],
}

import type { SourceAttributeFamily } from './source-attributes.ts'

export const MARKED_ATTRIBUTE = 'data-segnavia-marked'
export const LABEL_ATTRIBUTE = 'data-segnavia-label'

export const MARKED_EXCEPT_ATTRIBUTE = 'data-segnavia-marked-except'
export const LABEL_EXCEPT_ATTRIBUTE = 'data-segnavia-label-except'

export const CONDITION_ATTRIBUTE_FAMILY: SourceAttributeFamily = {
  name: 'condition',
  subjectAttributes: [],
  issues: () => [],
}

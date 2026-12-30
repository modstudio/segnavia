export const CONDITION_ATTRIBUTE = 'data-segnavia-condition'
export const DELIVERY_ATTRIBUTE = 'data-segnavia-delivery'
export const DELIVERY_LABEL_ATTRIBUTE = 'data-segnavia-delivery-label'
export const EXCEPT_ATTRIBUTE = 'data-segnavia-condition-except'

export const MARKED_ATTRIBUTE = 'data-segnavia-marked'
export const LABEL_ATTRIBUTE = 'data-segnavia-label'

export const MARKED_EXCEPT_ATTRIBUTE = 'data-segnavia-marked-except'
export const LABEL_EXCEPT_ATTRIBUTE = 'data-segnavia-label-except'

export const MARK_KINDS = [
  { source: CONDITION_ATTRIBUTE, mark: MARKED_ATTRIBUTE, label: LABEL_ATTRIBUTE, field: 'label' },
  { source: EXCEPT_ATTRIBUTE, mark: MARKED_EXCEPT_ATTRIBUTE, label: LABEL_EXCEPT_ATTRIBUTE, field: 'exceptLabel' },
] as const

export function conditionNames(value: string): string[] {
  return value.trim() === '' ? [] : value.trim().split(/\s+/)
}

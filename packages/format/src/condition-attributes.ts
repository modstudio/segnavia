export const CONDITION_ATTRIBUTE = 'data-segnavia-condition'
export const DELIVERY_ATTRIBUTE = 'data-segnavia-delivery'
export const DELIVERY_LABEL_ATTRIBUTE = 'data-segnavia-delivery-label'
export const EXCEPT_ATTRIBUTE = 'data-segnavia-condition-except'

export function conditionNames(value: string): string[] {
  return value.trim() === '' ? [] : value.trim().split(/\s+/)
}

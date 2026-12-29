export const CONDITION_ATTRIBUTE = 'data-segnavia-condition'
export const EXCEPT_ATTRIBUTE = 'data-segnavia-condition-except'

export function conditionNames(value: string): string[] {
  return value.trim() === '' ? [] : value.trim().split(/\s+/)
}

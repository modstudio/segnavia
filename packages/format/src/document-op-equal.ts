import { isRecord } from './closed-object.ts'

// Operation rows compare plain JSON values structurally when checking from/to values.
export function sameValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true
  if (Array.isArray(left) || Array.isArray(right))
    return (
      Array.isArray(left) &&
      Array.isArray(right) &&
      left.length === right.length &&
      left.every((value, index) => sameValue(value, right[index]))
    )
  if (!isRecord(left) || !isRecord(right)) return false
  const leftRecord = left
  const rightRecord = right
  const keys = Object.keys(leftRecord)
  return (
    keys.length === Object.keys(rightRecord).length &&
    keys.every((key) => key in rightRecord && sameValue(leftRecord[key], rightRecord[key]))
  )
}

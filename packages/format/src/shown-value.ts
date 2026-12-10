function shownUnserializable(value: unknown): string {
  if (typeof value === 'bigint' || typeof value === 'symbol' || typeof value === 'function') return value.toString()
  return Object.prototype.toString.call(value)
}

// Shows a value in a refusal: JSON where it can, the value's string form where JSON cannot, and "absent" for a missing value.
export function shownValue(value: unknown): string {
  if (value === undefined) return 'absent'
  if (typeof value === 'symbol' || typeof value === 'function') return shownUnserializable(value)
  try {
    return JSON.stringify(value)
  } catch {
    return shownUnserializable(value)
  }
}

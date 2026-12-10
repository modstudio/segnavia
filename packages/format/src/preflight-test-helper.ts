import type { PreflightEntry } from './preflight.ts'

export function preflightEntry(check: 'region-overset' | 'furniture-overset', subject = 'body'): PreflightEntry {
  return { check, subject, message: `Shorten ${subject} to clear it.` }
}

export function countIndexedRead(property: PropertyKey, onRead: () => void): void {
  if (typeof property === 'string' && /^\d+$/.test(property)) onRead()
}

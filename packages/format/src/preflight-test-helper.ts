import type { PreflightEntry } from './preflight.ts'

export function preflightEntry(check: 'region-overset' | 'furniture-overset', subject = 'body'): PreflightEntry {
  return { check, subject, message: `Shorten ${subject} to clear it.` }
}

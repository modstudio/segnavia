import type { PronunciationEntry } from '@segnavia/format'

export function longestTermsFirst(entries: readonly PronunciationEntry[]): PronunciationEntry[] {
  return [...entries].sort((left, right) => Array.from(right.term).length - Array.from(left.term).length)
}

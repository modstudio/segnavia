import { DEFAULT_HEADING_LISTING, hasText, type RunText } from '@segnavia/format'
import type { BookHeading } from './types.ts'

/** A section's own entry in the contents and outline: none where its label is blank. */
export function sectionHeading(
  entry: { title: RunText; contentsLabel?: RunText | undefined; subtitle?: RunText | undefined },
  id: string,
  number?: string,
): BookHeading[] {
  if (!hasText(entry.contentsLabel ?? entry.title)) return []
  return [
    {
      id,
      block: id,
      level: 1,
      text: entry.title,
      ...(number === undefined ? {} : { number }),
      ...(entry.contentsLabel === undefined ? {} : { contentsLabel: entry.contentsLabel }),
      ...(entry.subtitle === undefined ? {} : { subtitle: entry.subtitle }),
      sectionId: id,
      listed: DEFAULT_HEADING_LISTING,
    },
  ]
}

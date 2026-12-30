import { DEFAULT_HEADING_LISTING, plainText, type RunText } from '@segnavia/format'
import type { BookHeading } from './types.ts'

/** A section's own entry in the contents and outline: none where its label is blank. */
export function sectionHeading(
  entry: { title: RunText; contentsLabel?: RunText; subtitle?: RunText },
  id: string,
  number?: string,
): BookHeading[] {
  if (!plainText(entry.contentsLabel ?? entry.title).trim()) return []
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

/** How a message names a section: by its title, or by its id where the title says nothing. */
export function sectionLabel(title: string | undefined, id: string): string {
  const label = title?.trim()
  return label === undefined || label === '' ? id : label
}

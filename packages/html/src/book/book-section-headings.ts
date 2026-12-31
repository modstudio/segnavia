import type { RunText } from '@segnavia/format'
import { type BuiltSection, collectHeadings } from './book-held.ts'
import { sectionHeading } from './book-section-heading.ts'
import type { BookHeading } from './types.ts'

// A section's headings enter the shared headings, which feed both the contents and the PDF outline, only while the section is listed.

interface ChapterHeadingEntry {
  title?: RunText | undefined
  contentsLabel?: RunText | undefined
  subtitle?: RunText | undefined
  contents?: boolean | undefined
  contentsDepth?: number | undefined
}

export function withSectionDepth(headings: BookHeading[], depth: number, contentsDepth?: number): BookHeading[] {
  return depth > 0 || contentsDepth !== undefined
    ? headings.map((heading) => ({
        ...heading,
        ...(depth > 0 ? { depth } : {}),
        ...(contentsDepth === undefined ? {} : { contentsDepth }),
      }))
    : headings
}

export function appendHeldHeadings(
  entry: { contents?: boolean | undefined; contentsDepth?: number | undefined },
  headings: BookHeading[],
  depth: number,
  listed: BookHeading[],
): void {
  if (entry.contents) listed.push(...withSectionDepth(headings, depth, entry.contentsDepth))
}

export function appendChapterHeadings(
  entry: ChapterHeadingEntry,
  section: BuiltSection,
  depth: number,
  maxHeadingLevel: number,
  listed: BookHeading[],
  number?: string,
): void {
  if (entry.contents === false) return
  const title = entry.title === undefined ? [] : sectionHeading({ ...entry, title: entry.title }, section.info.id, number)
  listed.push(
    ...withSectionDepth(
      [...title, ...collectHeadings(section.node.children, section.info.id, maxHeadingLevel, 2)],
      depth,
      entry.contentsDepth,
    ),
  )
}

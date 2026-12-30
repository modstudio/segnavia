import { type Book, plainText, type RunText, resolveDirection } from '@segnavia/format'
import type { ChildNode } from 'domhandler'
import { element } from './dom.ts'
import type { CollectedNotes } from './notes.ts'
import { runTextNodes } from './run-nodes.ts'

// An untitled chapter leaves its scope heading blank, which would print as an empty line.
function titled(heading: RunText | undefined): RunText | undefined {
  return plainText(heading)?.trim() ? heading : undefined
}

export function noteRunNodes(book: Book, notes: CollectedNotes): ChildNode[] {
  let groupKey: string | undefined
  return notes.runs.flatMap((run) => {
    const groupHeading = run.groupKey !== undefined && run.groupKey !== groupKey ? titled(run.groupHeading) : undefined
    const heading = titled(run.heading)
    groupKey = run.groupKey
    return [
      ...(groupHeading === undefined
        ? []
        : [
            element(
              'p',
              { class: 'segnavia-notes-scope', dir: resolveDirection(book.dir, book.lang, plainText(groupHeading)) },
              runTextNodes(groupHeading),
            ),
          ]),
      ...(heading === undefined
        ? []
        : [
            element(
              'p',
              {
                class: 'segnavia-notes-scope',
                ...(run.headingScope ? { 'data-segnavia-scope': 'heading' } : {}),
                dir: resolveDirection(book.dir, book.lang, plainText(heading)),
              },
              runTextNodes(heading),
            ),
          ]),
      ...run.paragraphs,
    ]
  })
}

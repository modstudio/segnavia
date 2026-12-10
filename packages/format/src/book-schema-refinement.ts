import type { z } from 'zod'
import type { BookShape } from './book.ts'
import { lineKeyedNoteSeriesIssues } from './book-note-series.ts'
import { bookSections, isPlacedSection } from './book-section.ts'
import { Placement } from './placement.ts'

export function refineBookShape(book: z.infer<typeof BookShape>, ctx: z.RefinementCtx): void {
  for (const { entry, path } of bookSections({ ...book, body: book.body ?? book.chapters ?? [] })) {
    if (!isPlacedSection(entry)) continue
    try {
      Placement.parse(entry.placement, 'book')
    } catch (error) {
      ctx.addIssue({ code: 'custom', path: [...path, 'placement'], message: error instanceof Error ? error.message : String(error) })
    }
  }
  for (const issue of lineKeyedNoteSeriesIssues({ lang: book.lang, mode: book.mode, lineNumbers: book.lineNumbers, notes: book.notes })) {
    ctx.addIssue({ code: 'custom', ...issue })
  }
  const seen = new Set<string>()
  book.notes.forEach(({ name }, index) => {
    if (seen.has(name)) {
      ctx.addIssue({
        code: 'custom',
        path: ['notes', index, 'name'],
        message: `note series ${name} is duplicated; give every series a unique name`,
      })
    }
    seen.add(name)
    if (name !== 'footnote' && name !== 'endnote') {
      if (book.notes[index]?.placement === undefined)
        ctx.addIssue({ code: 'custom', path: ['notes', index, 'placement'], message: `note series ${name} needs placement` })
      if (book.notes[index]?.numbering === undefined)
        ctx.addIssue({ code: 'custom', path: ['notes', index, 'numbering'], message: `note series ${name} needs numbering` })
    }
  })
}

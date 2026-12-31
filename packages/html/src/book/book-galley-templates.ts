import type { Book, BookTemplate } from '@segnavia/format'
import { elements, parse } from '../sanitize.ts'
import { styleSetAttribute } from '../style-names.ts'
import { type BuiltSection, flowAttribs } from './book-held.ts'
import { removeAuthoredContentsPageReferenceMarkers } from './book-page-reference.ts'
import { element } from './dom.ts'

/** Builds the galley the composer measures: every template holder, then each root section, then the notes. */
export function bookGalleys(book: Book, sections: BuiltSection[], notes: ReturnType<typeof element>[]): ReturnType<typeof element> {
  return element('div', { 'data-segnavia-galleys': '' }, [
    ...galleyTemplates(book, sections),
    ...sections.map((section) => section.node),
    ...notes,
  ])
}

function galleyTemplates(book: Book, sections: BuiltSection[]): ReturnType<typeof element>[] {
  const templates = book.templates.map((template) => ({ ...template, parentRules: template.parentRules ?? book.parentRules }))
  const holders = templateHolders(templates, sections)
  removeAuthoredContentsPageReferenceMarkers(holders)
  return holders
}

function templateHolders(templates: BookTemplate[], sections: BuiltSection[]): ReturnType<typeof element>[] {
  // The HTML passes run before the composer clones a template. Share each rendered version within its style set.
  const selections = new Map<string, Set<string>>()
  for (const section of sections) {
    for (const page of elements(section.node.children)) {
      if (!page.attribs['data-segnavia-templated-page']) continue
      const name = page.attribs['data-template'] ?? ''
      const sets = selections.get(name) ?? new Set<string>()
      sets.add(page.attribs[styleSetAttribute] ?? '')
      selections.set(name, sets)
    }
  }
  return templates.flatMap((template) =>
    Array.from(selections.get(template.name) ?? [''], (set) =>
      element(
        'div',
        {
          'data-segnavia-template': template.name,
          hidden: '',
          ...(set ? { [styleSetAttribute]: set } : {}),
          ...flowAttribs(undefined, template.parentRules),
        },
        parse(template.html).children,
      ),
    ),
  )
}

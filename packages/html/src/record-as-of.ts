import {
  type AsOfDay,
  type Book,
  type BookChapterEntry,
  type BookFrontMatterEntry,
  type BookItem,
  type BookView,
  type Deck,
  isDesignedSection,
  isPart,
  isTemplatedSection,
} from '@segnavia/format'
import { fillAsOfBindings } from './as-of-bindings.ts'
import { bindRecordValues } from './record-values.ts'

type BookEntry = BookFrontMatterEntry | BookChapterEntry
type BookHtmlMapper = (html: string, scope?: { recordSlots?: readonly string[] }) => string
type ParentRegions = Record<string, { html: string }>

export function fillParentRegions<T extends ParentRegions>(regions: T, day: AsOfDay): T {
  return Object.fromEntries(
    Object.entries(regions).map(([name, region]) => [name, { ...region, html: fillAsOfBindings(region.html, day) }]),
  ) as T
}

function mapBookEntry<T extends BookEntry>(entry: T, apply: BookHtmlMapper): T {
  const recordSlots = 'recordTemplate' in entry ? entry.recordTemplate?.slots.map(({ key }) => key) : undefined
  const scope = recordSlots === undefined ? undefined : { recordSlots }
  if (isDesignedSection(entry)) return { ...entry, pages: entry.pages.map((page) => ({ ...page, html: apply(page.html) })) }
  if (isTemplatedSection(entry)) {
    return {
      ...entry,
      pages: entry.pages.map((page) => ({
        ...page,
        regions: Object.fromEntries(Object.entries(page.regions).map(([key, html]) => [key, apply(html)])),
      })),
    }
  }
  if ('html' in entry) return { ...entry, html: apply(entry.html, scope) }
  return entry
}

function mapBookItems(
  items: Book['body'],
  applyEntry: (entry: BookEntry) => BookEntry,
  applyPartHtml: BookHtmlMapper,
  visit?: (entry: BookItem) => void,
): Book['body'] {
  return items.map((entry) => {
    visit?.(entry)
    if (!isPart(entry)) return applyEntry(entry)
    return {
      ...entry,
      ...(entry.html === undefined ? {} : { html: applyPartHtml(entry.html) }),
      children: mapBookItems(entry.children, applyEntry, applyPartHtml, visit),
    }
  })
}

function mapBookEntries(
  book: Book,
  applyEntry: (entry: BookEntry) => BookEntry,
  applyPartHtml: BookHtmlMapper = (html) => html,
  visit?: (entry: BookItem) => void,
): Book {
  return {
    ...book,
    frontMatter: mapBookItems(book.frontMatter, applyEntry, applyPartHtml, visit),
    body: mapBookItems(book.body, applyEntry, applyPartHtml, visit),
    endMatter: mapBookItems(book.endMatter, applyEntry, applyPartHtml, visit),
  }
}

export function mapBookSectionsHtml(book: Book, apply: BookHtmlMapper, visit?: (entry: BookItem) => void): Book {
  return mapBookEntries(book, (entry) => mapBookEntry(entry, apply), apply, visit)
}

/** Maps section, part and template HTML carried by a book through one function. */
export function mapBookHtml(book: Book, apply: BookHtmlMapper): Book {
  return {
    ...mapBookSectionsHtml(book, apply),
    templates: book.templates.map((template) => ({ ...template, html: apply(template.html) })),
  }
}

export function bindBookRecordValues(book: Book, apply: BookHtmlMapper = (html) => html): Book {
  const bound = mapBookEntries(
    book,
    (entry) => {
      if (!('html' in entry)) return mapBookEntry(entry, apply)
      const recordSlots = entry.recordTemplate?.slots.map(({ key }) => key)
      const scope = recordSlots === undefined ? {} : { recordSlots }
      const section = bindRecordValues(entry)
      return { ...section, html: apply(section.html, scope) } as BookEntry
    },
    apply,
  )
  return {
    ...bound,
    templates: bound.templates.map((template) => ({
      ...template,
      html: apply(template.html, template.slots === undefined ? {} : { recordSlots: template.slots.map(({ key }) => key) }),
    })),
  }
}

export function fillBookAsOfBindings(book: Book, day: AsOfDay): Book {
  const filled = mapBookHtml(book, (html) => fillAsOfBindings(html, day))
  return {
    ...filled,
    parentPages: book.parentPages.map((parent) => ({
      ...parent,
      regions: fillParentRegions(parent.regions, day),
    })),
  }
}

/** Fills every author-HTML string carried by a lowered book view. */
export function fillBookViewAsOfBindings(view: BookView, day: AsOfDay): BookView {
  return {
    ...view,
    html: fillAsOfBindings(view.html, day),
    ...(view.flow === undefined ? {} : { flow: fillAsOfBindings(view.flow, day) }),
    ...(view.pagination === undefined
      ? {}
      : {
          pagination: {
            ...view.pagination,
            parents: view.pagination.parents.map((parent) => ({
              ...parent,
              regions: fillParentRegions(parent.regions, day),
            })),
          },
        }),
  }
}

export function fillDeckAsOfBindings(deck: Deck, day: AsOfDay): Deck {
  return {
    ...deck,
    slides: deck.slides.map((slide) =>
      'kind' in slide.content && slide.content.kind === 'html'
        ? { ...slide, content: { ...slide.content, html: fillAsOfBindings(slide.content.html, day) } }
        : slide,
    ),
  }
}

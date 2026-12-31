import { z } from 'zod'
import { BookOpens } from './book-opens.ts'
import { closedObject, defined } from './closed-object.ts'
import { ABSOLUTE_PX, lengthPx } from './css-length.ts'
import { Direction } from './direction.ts'
import { NumberingRestart, SectionNumbering } from './folio.ts'
import { NumberSystem } from './numbering.ts'
import { REGION_NAME } from './parent-regions.ts'
import { parentRules } from './parent-rules.ts'
import { PlacementShape } from './placement.ts'
import { RecordFacts, RecordValues } from './record-facts.ts'
import type { SectionOpensFact } from './section-opens-policy.ts'
import { Slots } from './slots.ts'
import { plainText, type RunText as RunTextValue, runTextField } from './text-run.ts'

export { BookOpens }
export const SECTION_BOUNDARY_CLASS = 'segnavia-section-boundary'
export const StructureNumber = z.union([z.string().min(1), z.number().int().positive().max(Number.MAX_SAFE_INTEGER), z.literal(false)])
export const StructureNumberingLevel = closedObject({ style: NumberSystem.optional(), restart: NumberingRestart.optional() })
export const PartNumbering = closedObject({ parts: StructureNumberingLevel.optional(), chapters: StructureNumberingLevel.optional() })

export const DesignedPage = closedObject({ html: z.string() })
export type DesignedPage = z.infer<typeof DesignedPage>

export { REGION_NAME } from './parent-regions.ts'
export const MAX_PART_DEPTH = 6

export const TemplatedPage = closedObject({
  template: z.string().min(1).optional(),
  regions: z.record(z.string(), z.string()),
})
export type TemplatedPage = z.infer<typeof TemplatedPage>

export const BookTemplate = closedObject({
  name: z.string().min(1),
  html: z.string(),
  parentRules: parentRules.optional(),
  parents: z.unknown().optional(),
  slots: Slots.optional(),
})
export type BookTemplate = z.infer<typeof BookTemplate>

const designedPagesRefusal = 'a designed section needs at least one page; add a page or remove the section to clear this refusal'
const templatedPagesRefusal = 'a templated section needs at least one page; add a page or remove the section to clear this refusal'

export { bookParentIssues } from './book-parent-refinement.ts'

const Title = runTextField('title', { emptyString: 'allowed' })
export const ContentsLabel = runTextField('contentsLabel', { emptyString: 'refused' })
export const Subtitle = runTextField('subtitle', { emptyString: 'refused' })

const sectionFields = {
  styleSet: z.string().optional(),
  id: z.string(),
  title: Title.optional(),
  contentsLabel: ContentsLabel.optional(),
  subtitle: Subtitle.optional(),
  contents: z.boolean().default(true),
  contentsDepth: z.number().int().min(1).max(6).optional(),
  opens: BookOpens.optional(),
  parentRules: parentRules.optional(),
  parents: z.unknown().optional(),
  numbering: SectionNumbering.optional(),
  number: StructureNumber.optional(),
  pageGeometry: z.string().optional(),
  lang: z.string().optional(),
  dir: Direction.optional(),
  values: RecordValues.optional(),
  record: RecordFacts.optional(),
  recordTemplate: closedObject({ name: z.string(), slots: Slots }).optional(),
  recordBody: z.string().optional(),
}

const partFields = {
  styleSet: z.string().optional(),
  id: z.string(),
  name: z.string().regex(REGION_NAME, 'a part name must be an HTML name token'),
  title: Title.optional(),
  contentsLabel: ContentsLabel.optional(),
  html: z.string().optional(),
  number: StructureNumber.optional(),
  numbering: PartNumbering.optional(),
  contents: z.boolean().default(true),
  opens: BookOpens.optional(),
  parentRules: parentRules.optional(),
  parents: z.unknown().optional(),
}

export const DesignedSection = closedObject({
  kind: z.literal('designed'),
  ...sectionFields,
  pages: z.array(DesignedPage, { error: designedPagesRefusal }).min(1, designedPagesRefusal),
})
export type DesignedSection = z.infer<typeof DesignedSection>

export const TemplatedSection = closedObject({
  kind: z.literal('templated'),
  ...sectionFields,
  template: z.string().min(1),
  pages: z.array(TemplatedPage, { error: templatedPagesRefusal }).min(1, templatedPagesRefusal),
})
export type TemplatedSection = z.infer<typeof TemplatedSection>

const optionalText = z
  .string()
  .transform((value) => (value.trim() ? value : undefined))
  .optional()
export const SectionOpener = closedObject({
  artwork: closedObject({ src: z.string() }).optional(),
  kavana: optionalText,
  description: optionalText,
  height: z
    .string()
    .trim()
    .refine((value) => lengthPx(value, ABSOLUTE_PX) !== undefined, 'use a positive absolute CSS length such as 40mm for opener.height')
    .optional(),
})

export const BookSection = closedObject({
  opener: SectionOpener.optional(),
  html: z.string(),
  ...sectionFields,
})
export type BookSection = z.infer<typeof BookSection>

export const BookContents = closedObject({
  id: z.string(),
  kind: z.literal('contents'),
  title: Title.optional(),
  opens: BookOpens.optional(),
  parentRules: parentRules.optional(),
  parents: z.unknown().optional(),
  numbering: SectionNumbering.optional(),
})
export type BookContents = z.infer<typeof BookContents>

export const PlacedSection = closedObject({ kind: z.literal('placed'), placement: PlacementShape, ...sectionFields })
export type PlacedSection = z.infer<typeof PlacedSection>

const flowingFront = BookSection.extend({ kind: z.literal('front').optional() })

export const BookFrontMatterEntry = z.discriminatedUnion('kind', [
  DesignedSection,
  TemplatedSection,
  BookContents,
  PlacedSection,
  flowingFront,
])
export type BookFrontMatterEntry = z.infer<typeof BookFrontMatterEntry>

export const Chapter = BookSection.omit({ contents: true }).extend({ title: Title })
export type Chapter = z.infer<typeof Chapter>

const flowingChapter = Chapter.extend({ kind: z.literal('chapter').optional() })

export const BookChapterEntry = z.discriminatedUnion('kind', [DesignedSection, TemplatedSection, PlacedSection, flowingChapter])
export type BookChapterEntry = z.infer<typeof BookChapterEntry>

export interface Part extends z.infer<z.ZodObject<typeof partFields>> {
  children: BookItem[]
}

export type BookItem = Part | BookFrontMatterEntry | BookChapterEntry

export const Part: z.ZodType<Part> = z.lazy(() => closedObject({ ...partFields, children: z.array(BookItem).default([]) }))
export const BookItem: z.ZodType<BookItem> = z.lazy(() => z.union([Part, BookFrontMatterEntry, BookChapterEntry]))

export type BookDivision = 'front' | 'body' | 'end'

interface BookSectionLocation {
  ancestry: {
    name: string
    styleSet?: string | undefined
    title?: RunTextValue
    id: string
    number?: z.infer<typeof StructureNumber>
    numbering?: z.infer<typeof PartNumbering>
  }[]
  depth: number
  path: (string | number)[]
}

export type BookSectionEntry = BookSectionLocation & { entry: BookItem; division: BookDivision; id: string }

export function isPart(entry: BookItem): entry is Part {
  return 'name' in entry
}

export interface BookDivisions {
  frontMatter: BookItem[]
  body: BookItem[]
  bodyKey?: 'body' | 'chapters'
  endMatter: BookItem[]
}

/** The canonical reading order for every feature that consumes a book. */
export function missingOpenerArtworkIds(book: BookDivisions): string[] {
  return bookSections(book).flatMap(({ entry, id }) => ('opener' in entry && entry.opener && !entry.opener.artwork?.src.trim() ? [id] : []))
}

export function bookSections(book: BookDivisions): BookSectionEntry[] {
  const sections: BookSectionEntry[] = []
  const walk = (
    items: BookItem[],
    division: BookDivision,
    parentPath: (string | number)[],
    ancestry: BookSectionEntry['ancestry'],
  ): void => {
    items.forEach((entry, index) => {
      const path = [...parentPath, index]
      if (!isPart(entry)) {
        sections.push({ entry, division, ancestry, depth: ancestry.length, path, id: entry.id })
        return
      }
      const id = entry.id
      if (entry.html !== undefined || entry.title !== undefined || entry.opens === 'continue')
        sections.push({ entry, division, ancestry, depth: ancestry.length, path, id })
      walk(
        entry.children,
        division,
        [...path, 'children'],
        [
          ...ancestry,
          defined({ name: entry.name, styleSet: entry.styleSet, title: entry.title, id, number: entry.number, numbering: entry.numbering }),
        ],
      )
    })
  }
  walk(book.frontMatter, 'front', ['frontMatter'], [])
  walk(book.body, 'body', [book.bodyKey ?? 'body'], [])
  walk(book.endMatter, 'end', ['endMatter'], [])
  return sections
}

export function isBookContents(entry: BookItem): entry is BookContents {
  return 'kind' in entry && entry.kind === 'contents'
}

export function isDesignedSection(entry: BookItem): entry is DesignedSection {
  return 'kind' in entry && entry.kind === 'designed'
}

export function isTemplatedSection(entry: BookItem): entry is TemplatedSection {
  return 'kind' in entry && entry.kind === 'templated'
}

export function isPlacedSection(entry: BookItem): entry is PlacedSection {
  return 'kind' in entry && entry.kind === 'placed'
}

export function flowingSection(entry: BookItem): boolean {
  return !isPart(entry) && !isBookContents(entry) && !isDesignedSection(entry) && !isTemplatedSection(entry) && !isPlacedSection(entry)
}

export function bookSectionOpensFacts(book: BookDivisions): SectionOpensFact[] {
  return bookSections(book).map(({ entry, id, path }) =>
    defined({
      id,
      title: plainText(entry.title),
      path,
      sequence: path.slice(0, -1).join('.'),
      flowing: flowingSection(entry) || (isPart(entry) && (entry.html !== undefined || entry.opens === 'continue')),
      subject: isPart(entry) ? ('Part' as const) : undefined,
      opens: entry.opens,
      numbering: !isPart(entry) && 'numbering' in entry ? entry.numbering : undefined,
      parentRules: entry.parentRules,
      pageGeometry: 'pageGeometry' in entry ? entry.pageGeometry : undefined,
    }),
  )
}

export function isChapter(entry: BookChapterEntry): entry is Chapter {
  return !isDesignedSection(entry) && !isTemplatedSection(entry) && !isPlacedSection(entry)
}

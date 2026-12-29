import {
  type Book,
  type BookContents,
  type BookSectionEntry,
  type BookTemplate,
  bookSections,
  type DesignedSection,
  isBookContents,
  isDesignedSection,
  isPart,
  isTemplatedSection,
  MAX_HEADING_LEVEL,
  noteMarkerIssues,
  plainText,
  resolveDirection,
  type StructureNumberValue,
  structureNumbers,
  type TemplatedSection,
} from '@segnavia/format'
import type { Document } from 'domhandler'
import { elements, parse, serialize } from '../sanitize.ts'
import { chapterSection } from './book-chapter-section.ts'
import { addContents } from './book-contents.ts'
import { notesGalleys, targetLinks, variableSetPoints, withBlankPages } from './book-document-nodes.ts'
import {
  BOOK_COLUMN_MAX,
  BOOK_COLUMN_MIN,
  bookDocumentCss,
  bookFlowPageGeometry,
  markBlockPositions,
  resolveBookBuild,
} from './book-flow.ts'
import { selectedFlowRoots } from './book-flow-selection.ts'
import {
  authoredSection,
  authoredSectionAttributeIssues,
  type BuiltSection,
  designedSection,
  designedSectionAttributeIssues,
  flowAttribs,
  numberingAttribs,
  sectionHeading,
  sectionNode,
  templatedSection,
  templatedSectionIssues,
  templateHolders,
  templateRegionIssues,
} from './book-held.ts'
import { duplicateIdIssues, pageReferenceIssues, reservedIdIssues } from './book-issues.ts'
import {
  pageReferenceNodes,
  pageReferenceTarget,
  pageReferenceTargets,
  removeAuthoredContentsPageReferenceMarkers,
} from './book-page-reference.ts'
import { addPart } from './book-part-build.ts'
import { decorateSection } from './book-section-decoration.ts'
import { appendChapterHeadings, appendHeldHeadings, withSectionDepth } from './book-section-headings.ts'
import { element, linkChildren, text } from './dom.ts'
import { noteRunNodes } from './note-run-nodes.ts'
import { type CollectedNotes, noteSectionContext, noteState, transformNotes } from './notes.ts'
import { runTextNodes } from './run-nodes.ts'
import { type BookBuild, type BookDocument, type BookDocumentOptions, type BookHeading, bookPrintPart } from './types.ts'

function contentsSection(
  entry: Pick<BookContents, 'id' | 'title' | 'opens' | 'parentRules' | 'numbering'>,
  build: BookBuild,
): BuiltSection {
  const { id } = entry
  const title = entry.title
  const children = title !== undefined ? [element('h1', { class: 'segnavia-contents-title', dir: 'ltr' }, runTextNodes(title))] : []
  return {
    info: {
      id,
      kind: 'contents',
      division: 'front',
      title: plainText(title),
      opens: entry.opens,
      parentRules: entry.parentRules,
    },
    node: sectionNode(
      'contents',
      id,
      children,
      build,
      title,
      flowAttribs(entry.opens, entry.parentRules, numberingAttribs(entry.numbering)),
    ),
  }
}

function appendDesigned(
  entry: DesignedSection,
  id: string,
  kind: 'front' | 'designed',
  book: Book,
  build: DocumentBuild,
  sectionEntry: BookSectionEntry,
) {
  const held = designedSection(
    entry,
    id,
    kind,
    sectionEntry.division,
    build.build,
    MAX_HEADING_LEVEL,
    build.build === 'flow' ? bookFlowPageGeometry(book, entry.pageGeometry) : undefined,
    build.structureNumbers.get(sectionEntry.id)?.text,
  )
  build.sections.push(held.built)
  decorateSection(sectionEntry, build)
  build.issues.push(...reservedIdIssues(held.built), ...columnIssues(held.built), ...designedSectionAttributeIssues(entry, id))
  appendHeldHeadings(entry, held.headings, sectionEntry.depth, build.headings)
  const context = noteSectionContext(sectionEntry, held.built.info.id, 0, entry.title, build.partTargets)
  transformNotes(held.built.node, book, context, build.notes, build.build === 'galley')
}

function appendTemplated(
  entry: TemplatedSection,
  id: string,
  kind: 'front' | 'templated',
  book: Book,
  build: DocumentBuild,
  sectionEntry: BookSectionEntry,
) {
  const held = templatedSection(
    entry,
    id,
    kind,
    sectionEntry.division,
    build.build,
    MAX_HEADING_LEVEL,
    build.templates,
    build.build === 'flow' ? bookFlowPageGeometry(book, entry.pageGeometry) : undefined,
    build.structureNumbers.get(sectionEntry.id)?.text,
  )
  build.sections.push(held.built)
  decorateSection(sectionEntry, build)
  build.issues.push(...reservedIdIssues(held.built), ...columnIssues(held.built), ...templatedSectionIssues(entry, id, build.templates))
  appendHeldHeadings(entry, held.headings, sectionEntry.depth, build.headings)
  const context = noteSectionContext(sectionEntry, held.built.info.id, 0, entry.title, build.partTargets)
  transformNotes(held.built.node, book, context, build.notes, build.build === 'galley')
}

function columnsValueOk(value: string, node: Element): boolean {
  if (!/^[0-9]+$/.test(value)) return false
  const count = Number(value)
  if (count >= BOOK_COLUMN_MIN && count <= BOOK_COLUMN_MAX) return true
  return count <= 6 && count > 4 && elements(node.children).some((child) => child.attribs['data-segnavia-role'] === 'direction')
}

function columnIssues(section: BuiltSection): string[] {
  const where = `${section.info.title ?? section.info.id} (${section.info.id})`
  return elements(section.node.children).flatMap((node) => {
    const value = node.attribs['data-columns']
    if (value === undefined || columnsValueOk(value, node)) return []
    return [
      `The ${node.name} in ${where} could not establish data-columns ${JSON.stringify(value)}; set it to an integer from ${BOOK_COLUMN_MIN} to ${BOOK_COLUMN_MAX} to clear this`,
    ]
  })
}

function notesHeading(book: Book, notes: CollectedNotes): ReturnType<typeof element> {
  return element('h1', { class: notes.series.titleClass, dir: resolveDirection(book.dir, book.lang, notes.series.title) }, [
    text(notes.series.title),
  ])
}

function notesSection(
  book: Book,
  notes: CollectedNotes,
  build: BookBuild,
  id: string,
  title: string | undefined,
  parts?: Record<string, string>,
  opens?: string,
): BuiltSection {
  const runs = noteRunNodes(book, notes)
  return {
    info: {
      id,
      kind: 'endnotes',
      division: notes.targetId === 'book' ? 'body' : notes.division,
      title: notes.series.title,
      parts,
      parentRules: book.parentRules,
    },
    node: sectionNode('endnotes', id, [notesHeading(book, notes), ...runs], build, title, {
      ...flowAttribs(opens, book.parentRules),
      ...(parts ? { 'data-segnavia-parts': JSON.stringify(parts) } : {}),
      ...(notes.series.placement === 'chapter' && notes.chapter > 0 ? { 'data-segnavia-chapter': String(notes.chapter) } : {}),
    }),
  }
}

export interface DocumentBuild {
  build: BookBuild
  notes: ReturnType<typeof noteState>
  sections: BuiltSection[]
  headings: BookHeading[]
  issues: string[]
  templates: Map<string, BookTemplate>
  designedNumber: number
  templatedNumber: number
  chapterNumber: number
  partTargets: Map<string, string>
  pendingPartHeadings: (Pick<BookHeading, 'level' | 'depth' | 'text' | 'number' | 'contentsLabel'> & { partId: string })[]
  structureNumbers: Map<string, StructureNumberValue>
}

function addFrontMatter(book: Book, build: DocumentBuild): BuiltSection | undefined {
  let contents: BuiltSection | undefined
  for (const sectionEntry of bookSections(book)) {
    if (sectionEntry.division !== 'front') continue
    const { entry } = sectionEntry
    if (isPart(entry)) {
      addPart(sectionEntry, build, book)
      continue
    }
    if (isBookContents(entry)) {
      contents = contentsSection({ ...entry, parentRules: entry.parentRules ?? book.parentRules }, build.build)
      build.sections.push(contents)
      decorateSection(sectionEntry, build)
      continue
    }
    if (isDesignedSection(entry)) {
      build.designedNumber += 1
      appendDesigned({ ...entry, parentRules: entry.parentRules ?? book.parentRules }, sectionEntry.id, 'front', book, build, sectionEntry)
      continue
    }
    if (isTemplatedSection(entry)) {
      build.templatedNumber += 1
      appendTemplated(entry, sectionEntry.id, 'front', book, build, sectionEntry)
      continue
    }
    if (!('html' in entry)) continue
    const section = authoredSection({ ...entry, parentRules: entry.parentRules ?? book.parentRules }, sectionEntry.id, build.build)
    build.sections.push(section)
    decorateSection(sectionEntry, build)
    build.issues.push(...reservedIdIssues(section), ...columnIssues(section), ...authoredSectionAttributeIssues(entry, sectionEntry.id))
    if ('contents' in entry && entry.contents && entry.title !== undefined) {
      build.headings.push(
        ...withSectionDepth(
          [sectionHeading({ ...entry, title: entry.title }, section.info.id, build.structureNumbers.get(sectionEntry.id)?.text)],
          sectionEntry.depth,
          entry.contentsDepth,
        ),
      )
    }
    transformNotes(
      section.node,
      book,
      noteSectionContext(sectionEntry, section.info.id, 0, entry.title, build.partTargets),
      build.notes,
      build.build === 'galley',
    )
  }
  return contents
}

function addChapters(book: Book, build: DocumentBuild, division: 'body' | 'end' = 'body'): void {
  let flowingHeadingScopeKey: string | undefined
  for (const sectionEntry of bookSections(book)) {
    if (sectionEntry.division !== division) continue
    const { entry } = sectionEntry
    if (isPart(entry)) {
      addPart(sectionEntry, build, book)
      continue
    }
    if (isBookContents(entry)) continue
    if (isDesignedSection(entry)) {
      build.designedNumber += 1
      appendDesigned(
        { ...entry, parentRules: entry.parentRules ?? book.parentRules },
        sectionEntry.id,
        'designed',
        book,
        build,
        sectionEntry,
      )
      continue
    }
    if (isTemplatedSection(entry)) {
      build.templatedNumber += 1
      appendTemplated(entry, sectionEntry.id, 'templated', book, build, sectionEntry)
      continue
    }
    if (!('html' in entry)) continue
    build.chapterNumber += 1
    const chapterHeadingScopeKey = String(build.chapterNumber)
    const headingScopeKey = entry.opens === 'continue' ? (flowingHeadingScopeKey ?? chapterHeadingScopeKey) : chapterHeadingScopeKey
    flowingHeadingScopeKey = headingScopeKey
    const section = chapterSection(
      { ...entry, parentRules: entry.parentRules ?? book.parentRules },
      build.chapterNumber,
      sectionEntry.division,
      build.build,
    )
    build.sections.push(section)
    decorateSection(sectionEntry, build)
    build.issues.push(...reservedIdIssues(section), ...columnIssues(section), ...authoredSectionAttributeIssues(entry, sectionEntry.id))
    appendChapterHeadings(
      entry,
      section,
      sectionEntry.depth,
      MAX_HEADING_LEVEL,
      build.headings,
      build.structureNumbers.get(sectionEntry.id)?.text,
    )
    transformNotes(
      section.node,
      book,
      noteSectionContext(sectionEntry, section.info.id, build.chapterNumber, entry.title, build.partTargets, headingScopeKey),
      build.notes,
      build.build === 'galley',
    )
  }
}

function collectedSectionId(notes: CollectedNotes): string {
  const prefix = notes.series.sectionIdPrefix
  if (notes.targetId === 'book') return prefix
  if (notes.series.placement === 'part') return `${prefix}-${notes.placementKey.replace(/^segnavia-/, '')}`
  return `${prefix}-${notes.targetId.replace(/^segnavia-/, '')}`
}

function insertCollectedSections(book: Book, build: DocumentBuild): void {
  const order = new Map(book.notes.map((series, index) => [series.name, index]))
  const collected = [...build.notes.collected.values()].sort(
    (left, right) => (order.get(left.series.name) ?? 0) - (order.get(right.series.name) ?? 0),
  )
  for (const notes of [...collected].reverse()) {
    if (notes.targetId === 'book') continue
    const targetId = notes.series.placement === 'part' ? (build.partTargets.get(notes.placementKey) ?? notes.targetId) : notes.targetId
    notes.targetId = targetId
    const index = build.sections.findIndex(({ info }) => info.id === targetId)
    if (index < 0) {
      build.issues.push(`note series ${notes.series.name} could not find placement target ${targetId}; keep the owning section in the book`)
      continue
    }
    const owner = build.sections[index]
    const parts = owner?.node.attribs['data-segnavia-parts']
    build.sections.splice(
      index + 1,
      0,
      notesSection(
        book,
        notes,
        build.build,
        collectedSectionId(notes),
        owner?.info.title,
        parts ? (JSON.parse(parts) as Record<string, string>) : undefined,
        'any',
      ),
    )
  }
  for (const notes of collected) {
    if (notes.targetId !== 'book') continue
    const index = build.sections.findIndex(({ info }) => info.division === 'end')
    const sectionIndex = index < 0 ? build.sections.length : index
    const sectionId = collectedSectionId(notes)
    build.sections.splice(sectionIndex, 0, notesSection(book, notes, build.build, sectionId, notes.series.title))
    if (!notes.series.contents) continue
    const following = new Set(build.sections.slice(sectionIndex + 1).map(({ info }) => info.id))
    const headingIndex = build.headings.findIndex(({ sectionId: owner }) => following.has(owner))
    build.headings.splice(headingIndex < 0 ? build.headings.length : headingIndex, 0, sectionHeading(notes.series, sectionId))
  }
}

function writePageReferenceNumbers(book: Book, roots: ReturnType<typeof notesGalleys>, options: BookDocumentOptions): void {
  for (const node of pageReferenceNodes(roots)) {
    const id = pageReferenceTarget(node.attribs)
    if (!id) continue
    const page = options.pageNumbers?.[id] ?? ''
    node.children = [text(page)]
    node.attribs.dir = resolveDirection(book.dir, book.lang, page)
    if (options.crossLinks) node.attribs.href = `segnavia:target/${id}`
    linkChildren(node)
  }
}

export function bookDocument(book: Book, options: BookDocumentOptions = {}): BookDocument {
  const { build: requestedBuild, issue: buildIssue } = resolveBookBuild(book, options.build)
  const build: DocumentBuild = {
    build: requestedBuild,
    notes: noteState(),
    sections: [],
    headings: [],
    issues: [],
    templates: new Map(book.templates.map((template) => [template.name, template])),
    designedNumber: 0,
    templatedNumber: 0,
    chapterNumber: 0,
    partTargets: new Map(),
    pendingPartHeadings: [],
    structureNumbers: structureNumbers(bookSections(book), {
      lang: book.lang,
      parts: book.numbering.parts,
      chapters: book.numbering.chapters,
    }),
  }
  const contents = addFrontMatter(book, build)
  addChapters(book, build)
  addChapters(book, build, 'end')
  const { notes, sections, headings, issues } = build
  insertCollectedSections(book, build)
  const noteGalleys = notesGalleys(book.notes, notes.pageParagraphs)
  const holders =
    requestedBuild === 'galley'
      ? templateHolders(book.templates.map((template) => ({ ...template, parentRules: template.parentRules ?? book.parentRules })))
      : []
  removeAuthoredContentsPageReferenceMarkers([...sections.map((section) => section.node), ...noteGalleys, ...holders])
  if (contents) addContents(book, contents, headings, options)
  const scopes = [
    ...sections.map((section) => ({ owner: `${section.info.title ?? section.info.id} (${section.info.id})`, roots: [section.node] })),
    ...noteGalleys.map((galley) => ({
      owner: `page-placed note series ${galley.attribs['data-segnavia-note-series'] ?? ''}`,
      roots: [galley],
    })),
  ]
  const referenceIssues = pageReferenceIssues(sections, scopes)
  const referenceRoots = scopes.flatMap((scope) => scope.roots)
  const referenceTargets = pageReferenceTargets(referenceRoots)
  writePageReferenceNumbers(book, referenceRoots, options)
  if (requestedBuild !== 'print') markBlockPositions(sections)

  const visible = sections.filter((section) => options.part === undefined || bookPrintPart(section.info.division) === options.part)
  const setPointsBySection = variableSetPoints(sections, options.targets === true)
  const setPoints = visible.flatMap((section) => setPointsBySection.get(section) ?? [])
  const visibleRoots = selectedFlowRoots(visible, options.flowIds)
  const document = parse('') as Document
  document.children =
    requestedBuild === 'galley'
      ? [
          element('style', {}, [text(bookDocumentCss(book, requestedBuild))]),
          ...(options.targets ? [targetLinks(visible)] : []),
          element('div', { 'data-segnavia-galleys': '' }, [...holders, ...visibleRoots.map((section) => section.node), ...noteGalleys]),
        ]
      : [
          element('style', {}, [text(bookDocumentCss(book, requestedBuild))]),
          ...(options.targets ? [targetLinks(visible)] : []),
          ...withBlankPages(visibleRoots, options.blankBefore),
        ]
  linkChildren(document)
  return {
    html: serialize(document),
    sections: sections.map((section) => section.info),
    headings,
    setPoints,
    pageReferenceTargets: referenceTargets,
    issues: [
      ...(buildIssue ? [buildIssue] : []),
      ...noteMarkerIssues(book.notes, notes.used),
      ...notes.issues,
      ...templateRegionIssues(book.templates),
      ...issues,
      ...duplicateIdIssues(sections, headings),
      ...referenceIssues,
    ],
  }
}

import type { BookDivisions, BookItem } from './book-section.ts'
import { defined, isRecord, withoutFields } from './closed-object.ts'
import type { DocumentNode } from './document-nodes.ts'
import { type ExpandedRecordSection, recordExpansion } from './record-expansion.ts'
import { plainText, type RunText } from './text-run.ts'

type Division = 'front' | 'body' | 'end'
type Path = (string | number)[]

export const SECTION_CONTENTS_DEFAULT = true

export interface DocumentBookProjection {
  divisions: BookDivisions
  sourcePaths: Map<string, Path>
}

function pathKey(path: Path): string {
  return JSON.stringify(path)
}

function isFlowingBookItem(value: unknown): value is BookItem {
  return isRecord(value) && typeof value['id'] === 'string' && typeof value['html'] === 'string'
}

function withoutContents<T extends { contents?: unknown }>(value: T): Omit<T, 'contents'> {
  const result = { ...value }
  delete result.contents
  return result
}

function nodeId(node: { id?: string | undefined; title?: RunText | undefined }, path: Path): string {
  return node.id ?? (node.title === undefined ? path.join('.') : plainText(node.title))
}

function sectionFields(section: Extract<DocumentNode, { type: 'section' }>, path: Path) {
  return defined({
    id: nodeId(section, path),
    styleSet: section.styleSet,
    title: section.title,
    contentsLabel: section.contentsLabel,
    subtitle: section.subtitle,
    contents: section.contents ?? SECTION_CONTENTS_DEFAULT,
    contentsDepth: section.contentsDepth,
    opens: section.opens,
    parentRules: section.parentRules,
    numbering: section.numbering,
    number: section.number,
    pageGeometry: section.pageGeometry,
    lang: section.lang,
    dir: section.dir,
  })
}

export function documentSectionFields(section: Extract<DocumentNode, { type: 'section' }>, path: Path): ReturnType<typeof sectionFields> {
  return sectionFields(section, path)
}

function pageHtml(node: Extract<DocumentNode, { type: 'page' }>): string {
  if (node.body && 'html' in node.body) return node.body.html
  throw new Error('a book page needs an HTML body; provide body.html to clear this refusal')
}

function placement(node: Extract<DocumentNode, { type: 'placed' }>) {
  return withoutFields(node, ['type', 'id', 'conditions'])
}

function sectionItem(section: Extract<DocumentNode, { type: 'section' }>, division: Division, bookPath: Path): BookItem {
  const fields = documentSectionFields(section, bookPath)
  const pages = section.children.filter((node): node is Extract<DocumentNode, { type: 'page' }> => node.type === 'page')
  if (pages.length > 0 && pages.every((page) => page.regions !== undefined)) {
    const template = section.template
    if (!template) throw new Error('a templated section needs template; name a template to clear this refusal')
    return {
      kind: 'templated',
      ...fields,
      template,
      pages: pages.map((page) => defined({ template: page.template, regions: page.regions ?? {} })),
    }
  }
  if (pages.length > 0) return { kind: 'designed', ...fields, pages: pages.map((page) => ({ html: pageHtml(page) })) }
  const placed = section.children.find((node): node is Extract<DocumentNode, { type: 'placed' }> => node.type === 'placed')
  if (placed) return { kind: 'placed', ...fields, placement: placement(placed) }
  const flow = section.children.find((node): node is Extract<DocumentNode, { type: 'flow' }> => node.type === 'flow')
  if (flow) {
    const title = section.title ?? flow.title
    const flowFields = defined({ ...fields, opener: section.opener, title, html: flow.html })
    if (division !== 'body') return flowFields
    if (title === undefined) throw new Error('a body chapter needs a title; provide a section or flow title to clear this refusal')
    const chapterFields = withoutContents(flowFields)
    return { ...chapterFields, title }
  }
  throw new Error('a section needs a flow, page or placed child; add one to clear this refusal')
}

interface BookItemContext {
  division: Division
  sourcePath: Path
  bookPath: Path
  sourcePaths: Map<string, Path>
  expanded: Map<Extract<DocumentNode, { type: 'record' }>, ExpandedRecordSection>
}

function partItem(part: Extract<DocumentNode, { type: 'part' }>, context: BookItemContext): BookItem {
  const { division, sourcePath, bookPath, sourcePaths, expanded } = context
  return defined({
    id: nodeId(part, bookPath),
    styleSet: part.styleSet,
    name: part.name,
    title: part.title,
    contentsLabel: part.contentsLabel,
    html: part.html,
    number: part.number,
    numbering: part.numbering,
    contents: part.contents,
    opens: part.opens,
    parentRules: part.parentRules,
    children: part.children.map((child, index) =>
      bookItem(child, {
        division,
        sourcePath: [...sourcePath, 'children', index],
        bookPath: [...bookPath, 'children', index],
        sourcePaths,
        expanded,
      }),
    ),
  })
}

function bookItem(node: DocumentNode, context: BookItemContext): BookItem {
  const { division, sourcePath, bookPath, sourcePaths, expanded } = context
  sourcePaths.set(pathKey(bookPath), sourcePath)
  if (node.type === 'record') {
    const section = expanded.get(node)
    if (!section) throw new Error('record expansion was not established during lowering')
    return { ...section, id: section.id ?? nodeId(node, bookPath), contents: false }
  }
  if (node.type === 'part') return partItem(node, context)
  if (node.type === 'section') return sectionItem(node, division, bookPath)
  if (node.type === 'contents')
    return defined({
      id: nodeId(node, bookPath),
      kind: 'contents' as const,
      title: node.title,
      opens: node.opens,
      parentRules: node.parentRules,
      numbering: node.numbering,
    })
  if (node.type === 'flow') {
    if (division === 'body') {
      if (node.title === undefined) throw new Error('a body chapter needs a title; provide a flow title to clear this refusal')
      return { id: nodeId(node, bookPath), title: node.title, html: node.html }
    }
    const item = defined({ id: nodeId(node, bookPath), title: node.title, html: node.html })
    if (!isFlowingBookItem(item)) throw new Error('a flowing book item needs an id and HTML')
    return item
  }
  if (node.type === 'placed') return { id: nodeId(node, bookPath), kind: 'placed', contents: true, placement: placement(node) }
  throw new Error(`node ${node.type} cannot lower to a book entry; put it inside a section to clear this refusal`)
}

export function documentBookProjection(document: {
  children: DocumentNode[]
  templates?: Parameters<typeof recordExpansion>[0]['templates'] | undefined
}): DocumentBookProjection {
  const sourcePaths = new Map<string, Path>()
  const expanded = recordExpansion({ children: document.children, templates: document.templates ?? [] })
  const divisions = document.children.filter((node): node is Extract<DocumentNode, { type: 'division' }> => node.type === 'division')
  if (divisions.length === 0) {
    const body = document.children.map((node, index) =>
      bookItem(node, { division: 'body', sourcePath: ['children', index], bookPath: ['body', index], sourcePaths, expanded }),
    )
    return { divisions: { frontMatter: [], body, endMatter: [] }, sourcePaths }
  }
  const entries = (name: Division, key: 'frontMatter' | 'body' | 'endMatter') => {
    const result: BookItem[] = []
    document.children.forEach((node, divisionIndex) => {
      if (node.type !== 'division' || node.name !== name) return
      node.children.forEach((child, childIndex) => {
        const index = result.length
        result.push(
          bookItem(child, {
            division: name,
            sourcePath: ['children', divisionIndex, 'children', childIndex],
            bookPath: [key, index],
            sourcePaths,
            expanded,
          }),
        )
      })
    })
    return result
  }
  return {
    divisions: { frontMatter: entries('front', 'frontMatter'), body: entries('body', 'body'), endMatter: entries('end', 'endMatter') },
    sourcePaths,
  }
}

export function documentBookDivisions(document: {
  children: DocumentNode[]
  templates?: Parameters<typeof recordExpansion>[0]['templates'] | undefined
}): BookDivisions {
  return documentBookProjection(document).divisions
}

export function documentSourcePath(projection: DocumentBookProjection, bookPath: Path): Path {
  return projection.sourcePaths.get(pathKey(bookPath)) ?? bookPath
}

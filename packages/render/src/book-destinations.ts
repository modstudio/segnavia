import { PDFArray, PDFDict, type PDFDocument, PDFHexString, PDFName, PDFNumber, type PDFObject, PDFRef, PDFString } from 'pdf-lib'
import { RenderRefusedError } from './errors.ts'

export interface BookDestination {
  page: number
  x: number
  y: number
}

interface DestinationPart {
  pages: number
  destinations: Map<string, BookDestination>
}

export function joinedDestinations(front: DestinationPart, body: Pick<DestinationPart, 'destinations'>): Map<string, BookDestination> {
  const joined = new Map(front.destinations)
  for (const [id, target] of body.destinations) joined.set(id, { ...target, page: target.page + front.pages })
  return joined
}

const key = (value: string) => PDFName.of(value)
const resolve = (document: PDFDocument, value: PDFObject | undefined): PDFObject | undefined =>
  value instanceof PDFRef ? document.context.lookup(value) : value

export const pdfObject = resolve

export function pdfText(value: PDFObject | undefined): string | undefined {
  if (value instanceof PDFString || value instanceof PDFHexString) return value.decodeText()
  if (value instanceof PDFName) return value.toString().slice(1)
  return undefined
}

export function pdfDestination(
  document: PDFDocument,
  value: PDFObject | undefined,
  names?: ReadonlyMap<string, BookDestination>,
): BookDestination | undefined {
  let found = resolve(document, value)
  if (found instanceof PDFDict) found = resolve(document, found.get(key('D')))
  if (!(found instanceof PDFArray)) {
    const name = pdfText(found)
    return name ? names?.get(name) : undefined
  }
  const reference = found.get(0)
  if (!(reference instanceof PDFRef)) return undefined
  const page = document.getPages().findIndex((candidate) => candidate.ref.toString() === reference.toString())
  if (page < 0) return undefined
  const x = resolve(document, found.get(2))
  const y = resolve(document, found.get(3))
  return {
    page: page + 1,
    x: x instanceof PDFNumber ? x.asNumber() : 0,
    y: y instanceof PDFNumber ? y.asNumber() : document.getPage(page).getHeight(),
  }
}

interface NameTreeState {
  visited: Set<PDFObject>
  entries: number
  maxEntries: number
}

function countEntry(state: NameTreeState): void {
  state.entries += 1
  if (state.entries > state.maxEntries) {
    throw new RenderRefusedError(`A PDF destination name tree has more than the limit of ${state.maxEntries} entries.`)
  }
}

function nameTree(
  document: PDFDocument,
  value: PDFObject | undefined,
  output: Map<string, BookDestination>,
  state: NameTreeState,
  depth: number,
): void {
  if (!value) return
  if (depth > 64) throw new RenderRefusedError('A PDF destination name tree is deeper than the limit of 64 levels.')
  if (state.visited.has(value)) throw new RenderRefusedError('A PDF destination name tree contains a cycle.')
  state.visited.add(value)
  const dictionary = resolve(document, value)
  if (!(dictionary instanceof PDFDict)) return
  const names = resolve(document, dictionary.get(key('Names')))
  if (names instanceof PDFArray) {
    for (let index = 0; index + 1 < names.size(); index += 2) {
      countEntry(state)
      const name = pdfText(resolve(document, names.get(index)))
      const target = pdfDestination(document, names.get(index + 1))
      if (name && target) output.set(name, target)
    }
  }
  const kids = resolve(document, dictionary.get(key('Kids')))
  if (kids instanceof PDFArray) {
    for (let index = 0; index < kids.size(); index += 1) nameTree(document, kids.get(index), output, state, depth + 1)
  }
}

function translateDestination(
  document: PDFDocument,
  value: PDFObject | undefined,
  translations: ReadonlyMap<string, { x: number; y: number }>,
): void {
  let found = resolve(document, value)
  if (found instanceof PDFDict) found = resolve(document, found.get(key('D')))
  if (!(found instanceof PDFArray)) return
  const reference = found.get(0)
  if (!(reference instanceof PDFRef)) return
  const translation = translations.get(reference.toString())
  if (!translation) return
  for (const [index, amount] of [translation.x, translation.y].entries()) {
    const coordinate = resolve(document, found.get(index + 2))
    if (coordinate instanceof PDFNumber) found.set(index + 2, PDFNumber.of(coordinate.asNumber() + amount))
  }
}

function translateNameTree(
  document: PDFDocument,
  value: PDFObject | undefined,
  translations: ReadonlyMap<string, { x: number; y: number }>,
): void {
  const dictionary = resolve(document, value)
  if (!(dictionary instanceof PDFDict)) return
  const names = resolve(document, dictionary.get(key('Names')))
  if (names instanceof PDFArray) {
    for (let index = 1; index < names.size(); index += 2) translateDestination(document, names.get(index), translations)
  }
  const kids = resolve(document, dictionary.get(key('Kids')))
  if (kids instanceof PDFArray) {
    for (let index = 0; index < kids.size(); index += 1) translateNameTree(document, kids.get(index), translations)
  }
}

export function translateNamedDestinations(document: PDFDocument, translations: ReadonlyMap<string, { x: number; y: number }>): void {
  const names = resolve(document, document.catalog.get(key('Names')))
  if (names instanceof PDFDict) translateNameTree(document, names.get(key('Dests')), translations)
  const direct = resolve(document, document.catalog.get(key('Dests')))
  if (direct instanceof PDFDict) for (const [, value] of direct.entries()) translateDestination(document, value, translations)
}

function remapDestination(
  document: PDFDocument,
  value: PDFObject | undefined,
  replacements: ReadonlyMap<string, { page: PDFRef; x: number; y: number }>,
): void {
  let found = resolve(document, value)
  if (found instanceof PDFDict) found = resolve(document, found.get(key('D')))
  if (!(found instanceof PDFArray)) return
  const reference = found.get(0)
  if (!(reference instanceof PDFRef)) return
  const replacement = replacements.get(reference.toString())
  if (!replacement) return
  found.set(0, replacement.page)
  for (const [index, amount] of [replacement.x, replacement.y].entries()) {
    const coordinate = resolve(document, found.get(index + 2))
    if (coordinate instanceof PDFNumber) found.set(index + 2, PDFNumber.of(coordinate.asNumber() + amount))
  }
}

export function remapNamedDestinationPages(
  document: PDFDocument,
  replacements: ReadonlyMap<string, { page: PDFRef; x: number; y: number }>,
): void {
  const visit = (value: PDFObject | undefined): void => {
    const dictionary = resolve(document, value)
    if (!(dictionary instanceof PDFDict)) return
    const names = resolve(document, dictionary.get(key('Names')))
    if (names instanceof PDFArray)
      for (let index = 1; index < names.size(); index += 2) remapDestination(document, names.get(index), replacements)
    const kids = resolve(document, dictionary.get(key('Kids')))
    if (kids instanceof PDFArray) for (let index = 0; index < kids.size(); index += 1) visit(kids.get(index))
  }
  const names = resolve(document, document.catalog.get(key('Names')))
  if (names instanceof PDFDict) visit(names.get(key('Dests')))
  const direct = resolve(document, document.catalog.get(key('Dests')))
  if (direct instanceof PDFDict) for (const [, value] of direct.entries()) remapDestination(document, value, replacements)
}

// A document this library printed is trusted to hold as many names as it has
// targets, so only a caller reading received bytes passes an entry cap.
export function namedDestinations(document: PDFDocument, maxEntries = Number.POSITIVE_INFINITY): Map<string, BookDestination> {
  const output = new Map<string, BookDestination>()
  const state: NameTreeState = { visited: new Set(), entries: 0, maxEntries }
  const names = resolve(document, document.catalog.get(key('Names')))
  if (names instanceof PDFDict) nameTree(document, names.get(key('Dests')), output, state, 1)
  const direct = resolve(document, document.catalog.get(key('Dests')))
  if (direct instanceof PDFDict) {
    for (const [name, value] of direct.entries()) {
      countEntry(state)
      const target = pdfDestination(document, value)
      if (target) output.set(name.toString().slice(1), target)
    }
  }
  return output
}

function hiddenAnnotation(document: PDFDocument, annotation: PDFDict): boolean {
  const rectangle = resolve(document, annotation.get(key('Rect')))
  if (!(rectangle instanceof PDFArray) || rectangle.size() !== 4) return false
  const values = Array.from({ length: 4 }, (_, index) => resolve(document, rectangle.get(index)))
  if (!values.every((value) => value instanceof PDFNumber)) return false
  const [left = 0, bottom = 0, right = 0, top = 0] = values.map((value) => (value as PDFNumber).asNumber())
  return Math.abs(right - left) <= 1 && Math.abs(top - bottom) <= 1
}

export function explicit(document: PDFDocument, target: BookDestination, offset: number): PDFArray {
  return document.context.obj([document.getPage(offset + target.page - 1).ref, 'XYZ', target.x, target.y, null])
}

function customTarget(uri: string | undefined): string | undefined {
  if (!uri?.startsWith('segnavia:target/')) return undefined
  try {
    return decodeURIComponent(uri.slice('segnavia:target/'.length))
  } catch {
    return uri.slice('segnavia:target/'.length)
  }
}

export interface PdfAnnotationDestination {
  annotation: PDFDict
  destination?: BookDestination
  name?: string
  present: boolean
  action?: PDFDict
}

export function pdfAnnotationDestination(
  document: PDFDocument,
  object: PDFObject,
  names: ReadonlyMap<string, BookDestination>,
): PdfAnnotationDestination | undefined {
  const annotation = resolve(document, object)
  if (!(annotation instanceof PDFDict)) return undefined
  let raw = annotation.get(key('Dest'))
  const action = resolve(document, annotation.get(key('A')))
  if (!raw && action instanceof PDFDict && action.lookupMaybe(key('S'), PDFName) === key('GoTo')) raw = action.get(key('D'))
  if (!raw) return { annotation, present: false, ...(action instanceof PDFDict ? { action } : {}) }
  const found = resolve(document, raw)
  const name = pdfText(found)
  const destination = pdfDestination(document, found, names)
  return {
    annotation,
    present: true,
    ...(name ? { name } : {}),
    ...(destination ? { destination } : {}),
    ...(action instanceof PDFDict ? { action } : {}),
  }
}

export function rewriteBookLinks(
  document: PDFDocument,
  frontPages: number,
  front: Map<string, BookDestination>,
  body: Map<string, BookDestination>,
): void {
  for (const [pageIndex, page] of document.getPages().entries()) {
    const annotations = resolve(document, page.node.get(key('Annots')))
    if (!(annotations instanceof PDFArray)) continue
    const kept = Array.from({ length: annotations.size() }, (_, index) => annotations.get(index)).filter((object) =>
      rewriteAnnotation(document, object, pageIndex, frontPages, front, body, pageIndex < frontPages ? front : body),
    )
    if (kept.length > 0) page.node.set(key('Annots'), document.context.obj(kept))
    else page.node.delete(key('Annots'))
  }
}

function rewriteAnnotation(
  document: PDFDocument,
  object: PDFObject,
  pageIndex: number,
  frontPages: number,
  front: Map<string, BookDestination>,
  body: Map<string, BookDestination>,
  names: Map<string, BookDestination>,
): boolean {
  const resolved = pdfAnnotationDestination(document, object, names)
  if (!resolved) return true
  const { annotation } = resolved
  if (hiddenAnnotation(document, annotation)) return false
  const named = annotation.has(key('Dest')) ? resolved.name : undefined
  const action = resolved.action
  const uri = action ? pdfText(resolve(document, action.get(key('URI')))) : undefined
  const cross = customTarget(uri)
  const target = cross
    ? (front.get(cross) ?? body.get(cross))
    : named
      ? pageIndex < frontPages
        ? front.get(named)
        : body.get(named)
      : undefined
  if (cross && !target) throw new RenderRefusedError(`The segnavia link to ${cross} has no printed destination.`)
  if (target) {
    const offset = front.has(cross ?? '') || (!cross && pageIndex < frontPages) ? 0 : frontPages
    annotation.set(key('Dest'), explicit(document, target, offset))
    annotation.delete(key('A'))
  } else if (uri?.startsWith('segnavia:')) throw new RenderRefusedError(`The PDF still contains the segnavia link ${uri}.`)
  return true
}

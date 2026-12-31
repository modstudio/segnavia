import { type Book, type BookItem, isPart, type Plan } from '@segnavia/format'
import { RenderRefusedError } from './errors.ts'

export interface BookPdfChunk {
  name: string
  first: number
  last: number
}

function flowIds(items: readonly BookItem[]): Set<string> {
  const ids = new Set<string>()
  const visit = (entries: readonly BookItem[]): void => {
    for (const entry of entries) {
      ids.add(entry.id)
      if (isPart(entry)) visit(entry.children)
    }
  }
  visit(items)
  return ids
}

function firstPageFor(plan: Plan, ids: ReadonlySet<string>): number | undefined {
  const index = plan.pages.findIndex((page) => ids.has(page.flow))
  return index < 0 ? undefined : index + 1
}

function namedRange(name: string, first: number, last: number): BookPdfChunk | undefined {
  return first <= last ? { name, first, last } : undefined
}

export function bookPdfChunks(book: Pick<Book, 'frontMatter' | 'body' | 'endMatter'>, plan: Plan): BookPdfChunk[] {
  if (plan.pages.length === 0)
    throw new RenderRefusedError(
      "bookPdf chunks: 'parts' needs a Book with planned pages; give the Book pages or omit chunks to clear this refusal.",
    )
  let frontLast = 0
  for (const [index, page] of plan.pages.entries()) if (page.sequence === 'front') frontLast = index + 1
  const endFirst = firstPageFor(plan, flowIds(book.endMatter))
  const bodyLast = (endFirst ?? plan.pages.length + 1) - 1
  const parts = book.body.filter(isPart)
  const chunks: BookPdfChunk[] = []
  const front = namedRange('front matter', 1, frontLast)
  if (front) chunks.push(front)
  const bodyFirst = frontLast + 1
  if (parts.length === 0) {
    const body = namedRange('body', bodyFirst, bodyLast)
    if (body) chunks.push(body)
  } else {
    const starts = parts.map((part) => firstPageFor(plan, flowIds([part])))
    const missing = starts.indexOf(undefined)
    if (missing >= 0) {
      throw new RenderRefusedError(
        `The chunk for body Part ${String(missing + 1)} has no planned page; compute a new plan or remove chunks to clear this refusal.`,
      )
    }
    const resolved = starts.flatMap((start) => (start === undefined ? [] : [start]))
    if (resolved[0] !== bodyFirst) {
      throw new RenderRefusedError(
        `The first body Part starts on plan page ${String(resolved[0])}, after body page ${String(bodyFirst)}; ` +
          'put every body section in a top-level Part or remove chunks to clear this refusal.',
      )
    }
    resolved.forEach((first, index) => {
      const next = resolved[index + 1] ?? endFirst ?? plan.pages.length + 1
      const chunk = namedRange(`body Part ${String(index + 1)}`, first, next - 1)
      if (chunk) chunks.push(chunk)
    })
  }
  if (endFirst !== undefined) chunks.push({ name: 'end matter', first: endFirst, last: plan.pages.length })
  const covered = chunks.reduce((count, chunk) => count + chunk.last - chunk.first + 1, 0)
  if (covered !== plan.pages.length) {
    throw new RenderRefusedError(
      `The Book's ${String(chunks.length)} chunks cover ${String(covered)} of ${String(plan.pages.length)} planned pages; ` +
        'compute a new plan or remove chunks to clear this refusal.',
    )
  }
  return chunks
}

/** The composed papers a chunk prints, as indices from `start` up to but not including `end`. */
export function chunkPapers(
  chunk: Pick<BookPdfChunk, 'first' | 'last'>,
  papers: { composed: number; planned: number },
): { start: number; end: number } {
  if (papers.composed !== papers.planned)
    throw new RenderRefusedError(
      `The composed Book has ${String(papers.composed)} papers where the plan names ${String(papers.planned)} pages; ` +
        'keep every composed page in the Book or remove chunks to clear this refusal.',
    )
  return { start: chunk.first - 1, end: chunk.last }
}

/** Joins the chunks' named destinations; a repeated name keeps its first page, as it does in one print. */
export function offsetChunkDestinations(
  chunks: readonly { first: number; destinations: ReadonlyMap<string, { page: number; x: number; y: number }> }[],
): Map<string, { page: number; x: number; y: number }> {
  const destinations = new Map<string, { page: number; x: number; y: number }>()
  for (const chunk of chunks) {
    for (const [id, target] of chunk.destinations) {
      if (!destinations.has(id)) destinations.set(id, { ...target, page: target.page + chunk.first - 1 })
    }
  }
  return destinations
}

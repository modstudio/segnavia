import type { Plan } from '@segnavia/format'
import { namedDestinations, rewriteBookLinks } from './book-destinations.ts'
import { type BookPdfChunk, offsetChunkDestinations } from './book-pdf-chunks.ts'
import { writePlanFolios } from './book-structure.ts'
import type { PrintResult } from './overflow.ts'
import { createPdf, loadPdf } from './pdf-load.ts'
import { copyPdfParts } from './pdf-structure-merge.ts'

interface ChunkPrint extends PrintResult<true> {
  destinations: Map<string, { page: number; x: number; y: number }>
}

function combinedOverflow(results: readonly Omit<PrintResult<true>, 'bytes'>[]): PrintResult<true>['overflow'] {
  const first = results[0]?.overflow
  if (!first) throw new Error('A chunked Book needs at least one printed chunk.')
  return {
    ...first,
    extent: Math.max(...results.map((result) => result.overflow.extent)),
    clippedStart: Math.max(...results.map((result) => result.overflow.clippedStart)),
    clippedEnd: Math.max(...results.map((result) => result.overflow.clippedEnd)),
    elements: results.flatMap((result) => result.overflow.elements).slice(0, 20),
  }
}

export async function printBookChunks(
  plan: Plan,
  chunks: readonly BookPdfChunk[],
  print: (chunk: BookPdfChunk) => Promise<PrintResult<true>>,
): Promise<ChunkPrint> {
  const output = await createPdf()
  const destinations = new Map<string, { page: number; x: number; y: number }>()
  const results: Omit<PrintResult<true>, 'bytes'>[] = []
  const parts: { name: string; document: Awaited<ReturnType<typeof loadPdf>> }[] = []
  for (const chunk of chunks) {
    const { bytes, ...result } = await print(chunk)
    const document = await loadPdf(bytes)
    for (const [id, target] of offsetChunkDestinations([{ first: chunk.first, destinations: namedDestinations(document) }]))
      destinations.set(id, target)
    parts.push({ name: `The ${chunk.name} chunk`, document })
    results.push(result)
  }
  await copyPdfParts(output, parts)
  rewriteBookLinks(output, 0, new Map(), destinations)
  writePlanFolios(output, plan.folios)
  const fontFamily = results.map((result) => result.fontFamily).find((value) => value !== undefined)
  const fontFaceCss = results.map((result) => result.fontFaceCss).find((value) => value !== undefined)
  return {
    bytes: await output.save(),
    overflow: combinedOverflow(results),
    destinations,
    ...(fontFamily === undefined ? {} : { fontFamily }),
    ...(fontFaceCss === undefined ? {} : { fontFaceCss }),
  }
}

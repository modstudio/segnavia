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

function combinedOverflow(results: readonly PrintResult<true>[]): PrintResult<true>['overflow'] {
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
  const results: { chunk: BookPdfChunk; result: PrintResult<true>; document: Awaited<ReturnType<typeof loadPdf>> }[] = []
  for (const chunk of chunks) {
    const result = await print(chunk)
    results.push({ chunk, result, document: await loadPdf(result.bytes) })
  }
  const destinations = offsetChunkDestinations(
    results.map(({ chunk, document }) => ({ first: chunk.first, destinations: namedDestinations(document) })),
  )
  const output = await createPdf()
  await copyPdfParts(
    output,
    results.map(({ chunk, document }) => ({ name: `The ${chunk.name} chunk`, document })),
  )
  rewriteBookLinks(output, 0, new Map(), destinations)
  writePlanFolios(output, plan.folios)
  return {
    bytes: await output.save(),
    overflow: combinedOverflow(results.map(({ result }) => result)),
    destinations,
    ...(results.find(({ result }) => result.fontFamily)?.result.fontFamily
      ? { fontFamily: results.find(({ result }) => result.fontFamily)?.result.fontFamily }
      : {}),
    ...(results.find(({ result }) => result.fontFaceCss)?.result.fontFaceCss
      ? { fontFaceCss: results.find(({ result }) => result.fontFaceCss)?.result.fontFaceCss }
      : {}),
  }
}

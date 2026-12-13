import type { ComposedPagePlacement, OutlineSource } from '@segnavia/format'
import { type BookDestination, namedDestinations } from './book-destinations.ts'
import { writeDocumentOutlines } from './book-structure.ts'
import { loadPdf } from './pdf-load.ts'

export interface ImposedOutlineSource {
  bytes: Uint8Array
  inputPage: number
  source?: OutlineSource
}

function sheetDestination(
  destination: BookDestination,
  inputPage: number,
  placements: readonly ComposedPagePlacement[],
  sides: number,
): BookDestination | undefined {
  const placed = placements.find(
    ({ inputPage: placedInput, composedPage }) => placedInput === inputPage && composedPage === destination.page,
  )
  if (!placed) return undefined
  return { page: placed.placement.paper * sides + 1, x: 0, y: 0 }
}

async function outlineDestinations(
  input: ImposedOutlineSource,
  placements: readonly ComposedPagePlacement[],
  sides: number,
): Promise<Map<string, BookDestination>> {
  const source = await loadPdf(input.bytes)
  return new Map(
    [...namedDestinations(source)].flatMap(([id, destination]) => {
      const sheet = sheetDestination(destination, input.inputPage, placements, sides)
      return sheet ? [[id, sheet]] : []
    }),
  )
}

export async function writeImposedPdfOutlines(
  bytes: Uint8Array,
  sources: readonly ImposedOutlineSource[],
  placements: readonly ComposedPagePlacement[],
  sides: number,
): Promise<Uint8Array> {
  const document = await loadPdf(bytes)
  const inputs = await Promise.all(
    sources.flatMap((input) => {
      const source = input.source
      return source ? [outlineDestinations(input, placements, sides).then((destinations) => ({ source, destinations }))] : []
    }),
  )
  writeDocumentOutlines(document, inputs)
  return document.save()
}

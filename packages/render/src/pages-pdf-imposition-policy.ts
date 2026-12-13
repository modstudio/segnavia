import {
  documentImposition,
  type Imposition,
  type ImpositionInput,
  impositionPressRefusal,
  mixedImpositionGeometryRefusal,
  printedImpositionRefusal,
  printedSectionPapers,
} from '@segnavia/format'
import type { HtmlPage, PrintedHtmlPage } from '@segnavia/html'
import { RenderRefusedError } from './errors.ts'

export function pagesPdfImposition(
  pages: readonly (HtmlPage | PrintedHtmlPage)[],
  opts: { imposition?: ImpositionInput; preferCssPageSize?: boolean },
): Imposition | undefined {
  let imposition: Imposition | undefined
  try {
    imposition = documentImposition(pages, opts.imposition)
  } catch (error) {
    if (error instanceof RangeError) throw new RenderRefusedError(error.message)
    throw error
  }
  if (!imposition) return undefined
  for (const page of pages) {
    if (!page.printedPages) continue
    const refusal = mixedImpositionGeometryRefusal(printedSectionPapers(page))
    if (refusal) throw new RenderRefusedError(refusal)
  }
  const geometryRefusal = mixedImpositionGeometryRefusal(pages)
  if (geometryRefusal) throw new RenderRefusedError(geometryRefusal)
  const pressRefusal = impositionPressRefusal(pages)
  if (pressRefusal) throw new RenderRefusedError(pressRefusal)
  const printed = pages.filter((page) => page.printedPages)
  const printedRefusal = printed.length > 0 ? printedImpositionRefusal(printed, imposition) : undefined
  if (printedRefusal) throw new RenderRefusedError(printedRefusal)
  if (opts.preferCssPageSize) {
    throw new RenderRefusedError(
      'Pages in an imposition take their size from its paper. Remove preferCssPageSize, or remove the imposition, to clear this refusal.',
    )
  }
  return imposition
}

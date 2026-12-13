import { mixedImpositionGeometryRefusal } from './imposition-geometry-policy.ts'
import type { Imposition } from './imposition-schema.ts'
import { roundMillimeters, sheetMm, toMillimeters } from './paper.ts'
import type { Print } from './print.ts'

interface PrintedPage {
  print?: Pick<Print, 'paper' | 'orientation'> | undefined
}

function sizeLabel(size: { width: number; height: number }): string {
  return `${String(size.width)} mm × ${String(size.height)} mm`
}

export function printedImpositionRefusal(pages: readonly PrintedPage[], imposition: Imposition): string | undefined {
  const geometryRefusal = mixedImpositionGeometryRefusal(pages)
  if (geometryRefusal) return geometryRefusal
  if (imposition.fit !== 'contain') {
    return (
      `Printed pages do not accept imposition fit ${JSON.stringify(imposition.fit)}; ` +
      'remove fit or set it to "contain" to clear this refusal.'
    )
  }
  const cell = {
    width: roundMillimeters(toMillimeters(imposition.cell.width ?? 0, imposition.unit)),
    height: roundMillimeters(toMillimeters(imposition.cell.height, imposition.unit)),
  }
  const different = pages.flatMap((page, index) => {
    if (!page.print) return []
    const paper = sheetMm(page.print)
    return paper.width === cell.width && paper.height === cell.height ? [] : [{ index, paper }]
  })[0]
  if (!different) return undefined
  return (
    `Page ${String(different.index + 1)} is ${sizeLabel(different.paper)} but the imposition's cell is ${sizeLabel(cell)}. ` +
    "Set the cell to the page's paper, or change the page's paper."
  )
}

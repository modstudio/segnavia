import { mixedImpositionGeometryRefusal } from './imposition-geometry-policy.ts'
import { Imposition, type ImpositionInput } from './imposition-schema.ts'
import { roundMillimeters, sheetMm, toMillimeters } from './paper.ts'
import type { Print } from './print.ts'

interface PrintedPage {
  print?: (Pick<Print, 'paper' | 'orientation'> & Partial<Pick<Print, 'bleed' | 'safe'>>) | undefined
  imposition?: Imposition | undefined
}

interface PressPage {
  print?: Partial<Pick<Print, 'bleed' | 'safe'>> | undefined
}

const DOCUMENT_CALL_REFUSAL = "The Document already declares an imposition. Remove the render call's imposition, or the Document's."

function sameImposition(left: Imposition, right: Imposition): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}

export function documentImposition(
  pages: readonly Pick<PrintedPage, 'imposition'>[],
  callImposition: ImpositionInput | undefined,
): Imposition | undefined {
  const declared = pages.flatMap((page, index) => (page.imposition ? [{ imposition: page.imposition, index }] : []))
  const first = declared[0]
  if (first) {
    const conflict = declared.find(({ imposition }) => !sameImposition(first.imposition, imposition))
    if (conflict) {
      throw new RangeError(
        `Document inputs ${String(first.index + 1)} and ${String(conflict.index + 1)} declare different impositions. ` +
          'Remove one Document imposition so every input uses one imposition.',
      )
    }
    if (callImposition !== undefined) throw new RangeError(DOCUMENT_CALL_REFUSAL)
    return first.imposition
  }
  return callImposition === undefined ? undefined : Imposition.parse(callImposition)
}

export function impositionPressRefusal(pages: readonly PressPage[]): string | undefined {
  const first = { bleed: pages[0]?.print?.bleed ?? 0, safe: pages[0]?.print?.safe ?? 0 }
  for (let index = 1; index < pages.length; index += 1) {
    const current = { bleed: pages[index]?.print?.bleed ?? 0, safe: pages[index]?.print?.safe ?? 0 }
    for (const field of ['bleed', 'safe'] as const) {
      if (current[field] !== first[field]) {
        return (
          `Page ${String(index + 1)} has print.${field} ${String(current[field])} mm but page 1 has ${String(first[field])} mm. ` +
          `Set every page's print.${field} to one value, or print without imposition, to clear this refusal.`
        )
      }
    }
  }
  return undefined
}

function sizeLabel(size: { width: number; height: number }): string {
  return `${String(size.width)} mm × ${String(size.height)} mm`
}

function gridCellWidth(imposition: Imposition): number {
  const width = imposition.cell.width
  if (width === undefined) throw new Error('a refined grid imposition unexpectedly has no cell width')
  return width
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
  if (imposition.fold) return 'Printed pages do not accept a fold imposition; remove fold to clear this refusal.'
  const cell = {
    width: roundMillimeters(toMillimeters(gridCellWidth(imposition), imposition.unit)),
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

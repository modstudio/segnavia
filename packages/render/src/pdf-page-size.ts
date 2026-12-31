import { fromMillimeters, type PhysicalMargin } from '@segnavia/format'
import { PDFArray, PDFDict, type PDFDocument, PDFName, PDFNumber } from 'pdf-lib'
import { RenderRefusedError } from './errors.ts'
import { type PdfRectangle, pt } from './pdf-geometry.ts'
import { loadPdf } from './pdf-load.ts'

interface MillimeterPageSize {
  width: number
  height: number
}

const inches = (millimeters: number) => {
  const value = fromMillimeters(millimeters, 'in')
  const nearbyDecimal = Number(value.toFixed(12))
  const exact = Math.abs(value - nearbyDecimal) <= Number.EPSILON * Math.max(1, Math.abs(value)) * 2 ? nearbyDecimal : value
  return `${exact}in`
}

export const pagePdfSize = (size: MillimeterPageSize, margin?: PhysicalMargin) => ({
  width: inches(size.width),
  height: inches(size.height),
  ...(margin
    ? {
        margin: {
          top: inches(margin.top),
          right: inches(margin.right),
          bottom: inches(margin.bottom),
          left: inches(margin.left),
        },
      }
    : {}),
})

const DEFAULT_PAGE_SIZE_REMEDY = 'Remove any @page size rule that changes the paper, or set preferCssPageSize, to clear this refusal.'

export function pdfPageSizeCorrection(
  printed: PdfRectangle,
  exactMillimeters: MillimeterPageSize,
  remedy = DEFAULT_PAGE_SIZE_REMEDY,
): { mediaBox: PdfRectangle; translation: { x: number; y: number } } {
  const exact = { width: Number(pt(exactMillimeters.width).toFixed(12)), height: Number(pt(exactMillimeters.height).toFixed(12)) }
  if (Math.abs(printed.width - exact.width) > 2 || Math.abs(printed.height - exact.height) > 2) {
    throw new RenderRefusedError(
      `Chromium printed a ${printed.width.toFixed(2)} x ${printed.height.toFixed(2)} pt page where ${exact.width.toFixed(2)} x ${exact.height.toFixed(2)} pt was requested. ${remedy}`,
    )
  }
  return {
    mediaBox: { x: 0, y: 0, width: exact.width, height: exact.height },
    translation: { x: printed.x === 0 ? 0 : -printed.x, y: exact.height - printed.height - printed.y },
  }
}

function translateArray(array: PDFArray, x: number, y: number): void {
  for (let index = 0; index < array.size(); index += 1) {
    const value = array.lookup(index)
    if (value instanceof PDFNumber) array.set(index, PDFNumber.of(value.asNumber() + (index % 2 === 0 ? x : y)))
  }
}

export function translatePdfAnnotations(annotations: PDFArray | undefined, x: number, y: number): void {
  if (!annotations) return
  for (let index = 0; index < annotations.size(); index += 1) {
    const annotation = annotations.lookup(index)
    if (!(annotation instanceof PDFDict)) continue
    for (const name of ['Rect', 'QuadPoints']) {
      const points = annotation.lookupMaybe(PDFName.of(name), PDFArray)
      if (points) translateArray(points, x, y)
    }
  }
}

export async function setPdfPageSize(pdf: Uint8Array, size: MillimeterPageSize, remedy?: string): Promise<Uint8Array> {
  const document = await loadPdf(pdf)
  setDocumentPageSizes(
    document,
    document.getPages().map(() => size),
    remedy,
  )
  return document.save()
}

type PageSizeRemedy = string | ((index: number) => string)

/** Gives each page of a loaded document its exact planned paper; the caller saves the document. */
export function setDocumentPageSizes(document: PDFDocument, sizes: readonly MillimeterPageSize[], remedy?: PageSizeRemedy): void {
  if (document.getPageCount() !== sizes.length) {
    throw new RenderRefusedError(
      `Chromium printed ${document.getPageCount()} pages where the plan names ${sizes.length}; compute a new plan to clear this refusal.`,
    )
  }
  for (const [index, page] of document.getPages().entries()) {
    const size = sizes[index]
    if (!size)
      throw new RenderRefusedError(`The plan has no paper geometry for page ${index + 1}; compute a new plan to clear this refusal.`)
    const cropBox = page.node.CropBox()
    const correction = pdfPageSizeCorrection(page.getMediaBox(), size, typeof remedy === 'function' ? remedy(index) : remedy)
    page.translateContent(correction.translation.x, correction.translation.y)
    translatePdfAnnotations(page.node.Annots(), correction.translation.x, correction.translation.y)
    // Keep the exact box at origin 0 because PDF embedders such as pdf-lib ignore a MediaBox origin.
    page.setMediaBox(correction.mediaBox.x, correction.mediaBox.y, correction.mediaBox.width, correction.mediaBox.height)
    if (cropBox) page.setCropBox(correction.mediaBox.x, correction.mediaBox.y, correction.mediaBox.width, correction.mediaBox.height)
    // Plain pages have one exact paper box; press-only boxes would misstate that geometry.
    for (const name of ['BleedBox', 'TrimBox', 'ArtBox']) page.node.delete(PDFName.of(name))
  }
}

export async function setPdfPageSizes(pdf: Uint8Array, sizes: readonly MillimeterPageSize[], remedy?: PageSizeRemedy): Promise<Uint8Array> {
  const document = await loadPdf(pdf)
  setDocumentPageSizes(document, sizes, remedy)
  return document.save()
}

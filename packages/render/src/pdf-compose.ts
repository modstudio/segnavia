import type { Imposed, ImpositionSideBoxes, ImpositionSideMarks, MarkColor } from '@segnavia/format'
import {
  beginMarkedContent,
  clip,
  endMarkedContent,
  endPath,
  type PDFDocument,
  type PDFEmbeddedPage,
  type PDFPage,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
} from 'pdf-lib'
import type { PiecePlacement } from './pages-imposition.ts'
import { placementPdfGeometry } from './pages-imposition.ts'
import { type PdfRectangle, pdfBox, pdfPoint, pt } from './pdf-geometry.ts'
import { createPdf, loadPdf } from './pdf-load.ts'
import { drawCropMarks } from './pdf-marks.ts'

export async function embedOnePage(output: PDFDocument, bytes: Uint8Array, name: string): Promise<PDFEmbeddedPage> {
  const source = await loadPdf(bytes)
  const [embedded] = await output.embedPdf(source, [0])
  if (!embedded) throw new Error(`${name} has no PDF page.`)
  return embedded
}

export function drawClippedPage(target: PDFPage, embedded: PDFEmbeddedPage, draw: PdfRectangle, clipBox: PdfRectangle): void {
  target.pushOperators(pushGraphicsState(), rectangle(clipBox.x, clipBox.y, clipBox.width, clipBox.height), clip(), endPath())
  target.drawPage(embedded, draw)
  target.pushOperators(popGraphicsState())
}

export interface ImposedPdfPiece {
  key: string
  name: string
  bytes: Uint8Array
  sourcePage?: number
  artifact?: boolean
  placements: PiecePlacement[]
}

export interface ImposedPdfSide {
  boxes: ImpositionSideBoxes
  marks?: ImpositionSideMarks
}

async function embedPieces(output: PDFDocument, pieces: ImposedPdfPiece[]): Promise<Map<string, PDFEmbeddedPage>> {
  const embedded = new Map<string, PDFEmbeddedPage>()
  const sources = new Map<Uint8Array, ImposedPdfPiece[]>()
  for (const piece of pieces) {
    const sourcePieces = sources.get(piece.bytes) ?? []
    sourcePieces.push(piece)
    sources.set(piece.bytes, sourcePieces)
  }
  for (const [bytes, sourcePieces] of sources) {
    const source = await loadPdf(bytes)
    const pages = sourcePieces.map((piece) => piece.sourcePage ?? 0)
    for (const pageIndex of pages) {
      const page = source.getPage(pageIndex)
      if (!page.node.Contents()) page.drawRectangle({ x: 0, y: 0, width: 0, height: 0 })
    }
    const sourceEmbedded = await output.embedPdf(source, pages)
    for (const [index, piece] of sourcePieces.entries()) {
      const page = sourceEmbedded[index]
      if (!page) throw new Error(`${piece.name} has no PDF page ${String((piece.sourcePage ?? 0) + 1)}.`)
      embedded.set(piece.key, page)
    }
  }
  return embedded
}

function drawImposedSide(
  output: PDFDocument,
  imposed: Imposed,
  embedded: Map<string, PDFEmbeddedPage>,
  pieces: ImposedPdfPiece[],
  paperIndex: number,
  side: 'front' | 'back',
  boxes: ImpositionSideBoxes,
  marks: ImpositionSideMarks | undefined,
  markColor: MarkColor,
): void {
  const paper = output.addPage([pt(imposed.paper.width), pt(imposed.paper.height)])
  const trim = pdfBox(boxes.trim, imposed.paper.height)
  const bleedBox = pdfBox(boxes.bleedBox, imposed.paper.height)
  paper.setTrimBox(trim.x, trim.y, trim.width, trim.height)
  paper.setBleedBox(bleedBox.x, bleedBox.y, bleedBox.width, bleedBox.height)
  for (const piece of pieces) {
    const image = embedded.get(piece.key)
    if (!image) throw new Error(`${piece.name} was not embedded.`)
    for (const { placement, layout } of piece.placements) {
      if (placement.paper !== paperIndex || placement.side !== side) continue
      const { draw, clip: clipBox } = placementPdfGeometry(placement, layout, imposed.paper.height)
      if (piece.artifact) paper.pushOperators(beginMarkedContent('Artifact'))
      drawClippedPage(paper, image, draw, clipBox)
      if (piece.artifact) paper.pushOperators(endMarkedContent())
    }
  }
  drawCropMarks(
    paper,
    (marks?.marks ?? []).map((mark) => ({
      start: pdfPoint(mark.x1, mark.y1, imposed.paper.height),
      end: pdfPoint(mark.x2, mark.y2, imposed.paper.height),
      dashed: mark.dashed,
    })),
    markColor,
  )
}

export async function composeImposedPdf(
  imposed: Imposed,
  pieces: ImposedPdfPiece[],
  sides: ImposedPdfSide[],
  markColor: MarkColor,
  progress?: (done: number, total: number) => void,
): Promise<Uint8Array> {
  const output = await createPdf()
  const embedded = await embedPieces(output, pieces)
  const total = imposed.papers * sides.length
  let done = 0
  for (let paperIndex = 0; paperIndex < imposed.papers; paperIndex += 1) {
    for (const { boxes, marks } of sides) {
      drawImposedSide(output, imposed, embedded, pieces, paperIndex, boxes.side, boxes, marks, markColor)
      progress?.(++done, total)
    }
  }
  return output.save()
}

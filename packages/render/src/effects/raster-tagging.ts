// Finds the captured backdrop JPEGs in a printed PDF and tags them.
import { createHash } from 'node:crypto'
import { PDFName, PDFNumber, type PDFObject, PDFRawStream } from 'pdf-lib'
import { RenderRefusedError } from '../errors.ts'
import { loadPdf } from '../pdf-load.ts'
import type { RasterCapture } from './raster.ts'
import { BACKDROP_RASTER_IMAGE_KEY, GENERATED_EFFECT_IMAGE_KEY } from './types.ts'

const key = (name: string): PDFName => PDFName.of(name)
const number = (object: PDFObject | undefined): number | undefined => (object instanceof PDFNumber ? object.asNumber() : undefined)

// Equal captures share an identity, as their images do in the PDF.
const jpegIdentity = (width: number | undefined, height: number | undefined, bytes: Uint8Array): string =>
  `${String(width)}x${String(height)}:${createHash('sha256').update(bytes).digest('hex')}`

function embeddedJpegIdentity(object: PDFObject): string | undefined {
  if (!(object instanceof PDFRawStream) || object.dict.get(key('Subtype'))?.toString() !== '/Image') return undefined
  if (object.dict.get(key('Filter'))?.toString() !== '/DCTDecode') return undefined
  return jpegIdentity(number(object.dict.get(key('Width'))), number(object.dict.get(key('Height'))), object.contents)
}

export async function tagBackdropRasters(pdf: Uint8Array, captures: RasterCapture[]): Promise<Uint8Array> {
  if (captures.length === 0) return pdf
  const document = await loadPdf(pdf)
  const captured = new Set(captures.map(({ width, height, bytes }) => jpegIdentity(width, height, bytes)))
  const unmatched = new Set(captured)
  for (const [, object] of document.context.enumerateIndirectObjects()) {
    const identity = embeddedJpegIdentity(object)
    if (!(object instanceof PDFRawStream) || identity === undefined || !captured.has(identity)) continue
    // Chromium stores equal JPEGs once and draws that image in every region;
    // one it stored apart is tagged as well.
    unmatched.delete(identity)
    // The captured samples are sRGB and carry no profile, so keep their PDF
    // declaration local as DeviceRGB instead of introducing a page ICC space.
    object.dict.set(key('ColorSpace'), key('DeviceRGB'))
    object.dict.set(key(GENERATED_EFFECT_IMAGE_KEY), document.context.obj(true))
    object.dict.set(key(BACKDROP_RASTER_IMAGE_KEY), document.context.obj(true))
  }
  if (unmatched.size > 0)
    throw new RenderRefusedError(
      `Chromium did not embed ${unmatched.size} backdrop raster JPEG${unmatched.size === 1 ? '' : 's'} unchanged as DCTDecode images. Use a Chromium version that preserves print background JPEGs to clear this refusal.`,
    )
  return document.save()
}

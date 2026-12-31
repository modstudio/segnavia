import { expect, test } from 'bun:test'
import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib'
import { tagBackdropRasters } from './raster-tagging.ts'
import { BACKDROP_RASTER_IMAGE_KEY } from './types.ts'

const capture = (sample: number) => ({ bytes: Uint8Array.from([0xff, 0xd8, sample, 0xff, 0xd9]), width: 4, height: 2 })

async function pdfHolding(...samples: number[]): Promise<Uint8Array> {
  const document = await PDFDocument.create()
  document.addPage()
  for (const sample of samples) {
    const { bytes, width, height } = capture(sample)
    const dictionary = { Type: 'XObject', Subtype: 'Image', Filter: 'DCTDecode', Width: width, Height: height }
    document.context.register(document.context.stream(bytes, dictionary))
  }
  return document.save()
}

async function taggedImages(pdf: Uint8Array): Promise<boolean[]> {
  const document = await PDFDocument.load(pdf)
  return document.context
    .enumerateIndirectObjects()
    .flatMap(([, object]) =>
      object instanceof PDFRawStream && object.dict.get(PDFName.of('Subtype'))?.toString() === '/Image'
        ? [object.dict.has(PDFName.of(BACKDROP_RASTER_IMAGE_KEY)) && object.dict.get(PDFName.of('ColorSpace'))?.toString() === '/DeviceRGB']
        : [],
    )
}

test('tags the images of equal captures, whether the PDF stores them once or apart', async () => {
  const equal = [capture(1), capture(1), capture(1)]
  expect(await taggedImages(await tagBackdropRasters(await pdfHolding(1), equal))).toEqual([true])
  expect(await taggedImages(await tagBackdropRasters(await pdfHolding(1, 1, 1), equal))).toEqual([true, true, true])
})

test('refuses a capture the PDF does not hold and leaves other images untagged', async () => {
  const missing = [capture(1), capture(1), capture(2)]
  const refusal = await tagBackdropRasters(await pdfHolding(1), missing).then(
    () => '',
    (error: unknown) => String(error),
  )
  expect(refusal).toContain('did not embed 1 backdrop raster JPEG ')
  expect(await taggedImages(await tagBackdropRasters(await pdfHolding(1, 3), [capture(1)]))).toEqual([true, false])
})

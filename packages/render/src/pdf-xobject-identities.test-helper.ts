import { decodePDFRawStream, PDFDict, PDFDocument, PDFName, PDFRawStream } from 'pdf-lib'
import { pageContent } from './pdf-content.test-helper.ts'

export function markPdfPage(document: PDFDocument, page: ReturnType<PDFDocument['addPage']>, identity: string): void {
  page.node.addContentStream(document.context.register(document.context.stream(`% identity:${identity}\n`)))
}

export async function placedPdfIdentities(bytes: Uint8Array, pageIndex = 0): Promise<string[]> {
  const document = await PDFDocument.load(bytes)
  const page = document.getPage(pageIndex)
  const xObjects = page.node.Resources()?.lookup(PDFName.of('XObject'), PDFDict)
  const identities = new Map<string, string>()
  for (const [name, object] of xObjects?.entries() ?? []) {
    const stream = document.context.lookup(object)
    if (!(stream instanceof PDFRawStream)) continue
    const contents = new TextDecoder().decode(decodePDFRawStream(stream).decode())
    const identity = /% identity:([^\s]+)/.exec(contents)?.[1]
    if (identity) identities.set(name.toString(), identity)
  }
  return [...(await pageContent(bytes, pageIndex)).matchAll(/(\/[^\s]+) Do/g)].flatMap((match) => {
    const name = match[1]
    const identity = name === undefined ? undefined : identities.get(name)
    return identity ? [identity] : []
  })
}

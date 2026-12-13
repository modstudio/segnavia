import { paperPixels, printBoxes, sheetMm } from './paper.ts'
import type { Print } from './print.ts'

interface PrintedPageWithPrint {
  print?: Print | undefined
}

export function printedPagePrint(page: PrintedPageWithPrint): Print {
  if (!page.print) {
    throw new RangeError(
      'A composed page needs print paper before it can be placed on an imposed sheet; ' +
        'declare print.paper on the page, or print without imposition.',
    )
  }
  return page.print
}

export function usesPressLayout(print: Pick<Print, 'bleed' | 'marks'>): boolean {
  return print.bleed > 0 || print.marks
}

export function paperViewport(print: Print): { width: number; height: number } {
  const size = usesPressLayout(print) ? printBoxes(print).bleedBox : sheetMm(print)
  return { width: paperPixels(size.width), height: paperPixels(size.height) }
}

export function printedPageViewport(page: PrintedPageWithPrint): { width: number; height: number } {
  return paperViewport(printedPagePrint(page))
}

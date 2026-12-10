import type { z } from 'zod'
import type { BookPage } from './book.ts'
import { deckTrim } from './deck.ts'
import type { DocumentNode as DocumentNodeValue } from './document-nodes.ts'
import type { DOCUMENT_PROFILES, DocumentKind } from './document-profile.ts'
import type { LogicalMargin } from './margins.ts'
import { defaultPageNumbering, type NumberSystem } from './numbering.ts'
import type { PageSize } from './page.ts'
import { type Orientation, type Paper, sheetMm } from './paper.ts'
import { type PressGeometry, Print, pressSafeAreaIssues } from './print.ts'
import { type SectionNumberingFact, sectionNumberingIssues } from './section-numbering-policy.ts'
import { plainText } from './text-run.ts'

type DocumentProfile = (typeof DOCUMENT_PROFILES)[DocumentKind]
interface DocumentPrintSource {
  kind: string
  numbering?: NumberSystem | object | undefined
  settings?: { lang?: string | undefined } | undefined
  mode?: 'continuous' | 'paginated' | undefined
  children: DocumentNodeValue[]
  print?:
    | (PressGeometry & { paper?: Paper | undefined; orientation?: Orientation | undefined; margin?: LogicalMargin | undefined })
    | undefined
  page?: BookPage | undefined
  size?: PageSize | undefined
}

function documentNumberedSections(document: DocumentPrintSource): SectionNumberingFact[] {
  const sections: SectionNumberingFact[] = []
  const collect = (nodes: DocumentNodeValue[], division: 'front' | 'body' | 'end', path: (string | number)[]): void => {
    nodes.forEach((node, index) => {
      const nodePath = [...path, index]
      const heldDivision = node.type === 'division' ? node.name : division
      if ((node.type === 'section' || node.type === 'contents') && node.numbering !== undefined) {
        const title = plainText(node.title)
        const id = node.id ?? title ?? nodePath.join('.')
        sections.push({ id, ...(title === undefined ? {} : { title }), division: heldDivision, path: nodePath, numbering: node.numbering })
      }
      if ('children' in node && node.children !== undefined) collect(node.children, heldDivision, [...nodePath, 'children'])
    })
  }
  collect(document.children, 'body', ['children'])
  return sections
}

// Page does not check printed section numbering restarts, so printed documents establish them here.
export function refinePrintedSectionNumbering(document: DocumentPrintSource, ctx: z.RefinementCtx): void {
  if (document.kind !== 'printed') return
  const system = typeof document.numbering === 'string' ? document.numbering : defaultPageNumbering(document.settings?.lang)
  for (const issue of sectionNumberingIssues({
    mode: document.mode ?? 'paginated',
    systems: { frontMatter: system, body: system },
    sections: documentNumberedSections(document),
  }))
    ctx.addIssue({ code: 'custom', ...issue })
}

function pressTrim(document: DocumentPrintSource, profile: DocumentProfile): { width: number; height: number } | undefined {
  if (profile.printTrimSource === 'bookPage') return document.page ? sheetMm(document.page) : undefined
  if (profile.printTrimSource !== 'deckSize') return undefined
  return deckTrim(
    typeof document.size === 'object' && typeof document.size.width === 'number' && typeof document.size.height === 'number'
      ? document.size
      : undefined,
  )
}

export function refineDocumentPrint(document: DocumentPrintSource, profile: DocumentProfile, ctx: z.RefinementCtx): void {
  const print = document.print
  if (!print) return
  if (profile.printShape === 'none') {
    ctx.addIssue({ code: 'custom', path: ['print'], message: `${profile.printTrim}; remove print to clear this refusal` })
    return
  }
  for (const field of ['paper', 'orientation', 'margin'] as const) {
    if (profile.printShape === 'press' && print[field] !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['print', field],
        message: `print.${field} is not accepted because ${profile.printTrim}; remove print.${field} to clear this refusal`,
      })
    }
  }
  const paper = profile.printShape === 'paper' ? Print.safeParse(print) : undefined
  if (paper && !paper.success) {
    for (const issue of paper.error.issues) ctx.addIssue({ code: 'custom', path: ['print', ...issue.path], message: issue.message })
    return
  }
  const trim = pressTrim(document, profile)
  if (trim) for (const message of pressSafeAreaIssues(print, trim)) ctx.addIssue({ code: 'custom', path: ['print', 'safe'], message })
}

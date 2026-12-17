import { type Page, type ParentRules, PX_PER_MM, Refusal, type ResolvedParentPage, textArea } from '@segnavia/format'
import { fragmentationCss, type PrintedHtmlPage, TARGET_LINKS_CSS } from '@segnavia/html'
import { selectParent } from '@segnavia/layout'
import { COMPOSED_ATTRIBUTE, COMPOSED_VIEW_PRINT_CSS, GALLEY_PRINT_CSS } from './composer.ts'
import { LINE_NUMBER_BASE_CSS, SIDE_NOTE_BASE_CSS } from './line-number-style.ts'

export class PrintedPagesRefusedError extends Refusal {
  constructor(message: string) {
    super('printed-pages', message)
    this.name = 'PrintedPagesRefusedError'
  }
}

export interface PrintedPageGeometry {
  paperWidth: number
  paperHeight: number
  textWidth: number
  textHeight: number
  firstHeight: number
}

export function printedPageBaseCss(
  page: PrintedHtmlPage,
  pageRules: string,
  geometries: readonly { paper: { width: number } }[],
  hostBaseCss = '',
): string {
  const maxPaperWidth = Math.max(...geometries.map(({ paper }) => paper.width))
  return (
    `${pageRules}:where(html,body){margin:0!important;padding:0!important}` +
    `:where(html:not([${COMPOSED_ATTRIBUTE}]),html:not([${COMPOSED_ATTRIBUTE}]) body){block-size:0!important;min-block-size:0!important}` +
    `:where([data-segnavia-flow]){position:absolute}` +
    `:where([data-segnavia-pages]){inline-size:${maxPaperWidth}mm}` +
    `:where([data-segnavia-printed-page]:last-child){break-after:auto}` +
    GALLEY_PRINT_CSS +
    COMPOSED_VIEW_PRINT_CSS +
    LINE_NUMBER_BASE_CSS +
    (page.printedPages.sideNotes === undefined ? '' : SIDE_NOTE_BASE_CSS) +
    TARGET_LINKS_CSS +
    fragmentationCss(page.printedPages.fragmentation) +
    hostBaseCss
  )
}

function assertCandidate(
  parent: ResolvedParentPage,
  normal: ResolvedParentPage,
  normalSize: { width: number; height: number },
  candidate: { width: number; height: number },
  solelyFirst: boolean,
  context = '',
): void {
  if (candidate.width <= 0) {
    throw new PrintedPagesRefusedError(
      `Parent page "${parent.name}" could not establish a positive text width${context}; reduce its inner plus outer margins to clear this refusal.`,
    )
  }
  if (candidate.height <= 0) {
    throw new PrintedPagesRefusedError(
      `Parent page "${parent.name}" could not establish a positive text height${context}; reduce its top plus bottom margins to clear this refusal.`,
    )
  }
  if (Math.abs(candidate.width - normalSize.width) > 0.001) {
    throw new PrintedPagesRefusedError(
      `Parent pages "${normal.name}" and "${parent.name}" could not establish one text width; make their inner plus outer margins equal to clear this refusal.`,
    )
  }
  if (!solelyFirst && Math.abs(candidate.height - normalSize.height) > 0.001) {
    throw new PrintedPagesRefusedError(
      `Parent pages "${normal.name}" and "${parent.name}" could not establish one text height outside the first page; make their top plus bottom margins equal to clear this refusal.`,
    )
  }
}

function firstHeight(
  rules: ParentRules,
  byName: ReadonlyMap<string, ResolvedParentPage>,
  normal: ResolvedParentPage,
  height: number,
  textHeight: number,
): number {
  const name = selectParent(rules, {
    documentFirst: true,
    documentLast: false,
    sectionFirst: true,
    sectionLast: false,
    face: 'recto',
    blank: false,
  })
  const first = byName.get(name) as ResolvedParentPage
  const candidate = textArea(first, { width: 0, height }).height
  if (candidate <= 0) {
    throw new PrintedPagesRefusedError(
      `First parent page "${first.name}" could not establish a positive text height; reduce its top plus bottom margins to clear this refusal.`,
    )
  }
  if (candidate > textHeight + 0.001) {
    throw new PrintedPagesRefusedError(
      `First parent page "${first.name}" has a taller text height than "${normal.name}"; increase its top plus bottom margins to clear this refusal.`,
    )
  }
  return candidate
}

function assertLastMargins(rules: ParentRules, byName: ReadonlyMap<string, ResolvedParentPage>, normal: ResolvedParentPage): void {
  for (const rule of rules.filter((candidate) => candidate.when?.position === 'documentLast')) {
    const last = byName.get(rule.parent) as ResolvedParentPage
    if (JSON.stringify(last.margin) === JSON.stringify(normal.margin)) continue
    throw new PrintedPagesRefusedError(
      `Last parent page "${last.name}" could not establish geometry independent of which page is last; give it the same margins as "${normal.name}" to clear this refusal.`,
    )
  }
}

export function printedPageGeometry(
  page: PrintedHtmlPage,
  parents: ResolvedParentPage[],
  width: number,
  height: number,
  geometryName?: string,
): PrintedPageGeometry {
  const printed = page.printedPages as NonNullable<Page['printedPages']>
  const byName = new Map(parents.map((parent) => [parent.name, parent]))
  const normal = byName.get(printed.parentRules.at(-1)?.parent ?? '') as ResolvedParentPage
  const paper = { width, height }
  const normalSize = textArea(normal, paper)
  const matchingSections = printed.sections?.filter((section) => section.pageGeometry === geometryName) ?? []
  const section = matchingSections[0]
  const context = section ? ` for section "${section.title ?? section.id}" on paper ${width}mm by ${height}mm` : ''
  assertCandidate(normal, normal, normalSize, normalSize, false, context)
  const ruleLists = [printed.parentRules, ...matchingSections.flatMap((section) => (section.parentRules ? [section.parentRules] : []))]
  let openingHeight = normalSize.height
  for (const rules of ruleLists) {
    for (const name of new Set(rules.map((rule) => rule.parent))) {
      const parent = byName.get(name) as ResolvedParentPage
      const solelyFirst = rules.every((rule) => rule.parent !== name || rule.when?.position === 'documentFirst')
      assertCandidate(parent, normal, normalSize, textArea(parent, paper), solelyFirst, context)
    }
    openingHeight = Math.min(openingHeight, firstHeight(rules, byName, normal, height, normalSize.height))
    assertLastMargins(rules, byName, normal)
  }
  return {
    paperWidth: width * PX_PER_MM,
    paperHeight: height * PX_PER_MM,
    textWidth: normalSize.width * PX_PER_MM,
    textHeight: normalSize.height * PX_PER_MM,
    firstHeight: openingHeight * PX_PER_MM,
  }
}

import {
  bookPageName,
  type DocumentInput,
  DocumentMetadata,
  type DocumentMetadata as DocumentMetadataValue,
  defaultPageNumbering,
  divisionNumbering,
  type FontFailure,
  LIBRARY_HEAD_TEMPLATES,
  LIBRARY_VARIABLES,
  LIMIT_ACTUAL_PLACEHOLDER,
  type Limits,
  limitRefusalTemplate,
  type NewId,
  type NumberSystem,
  type OriginApproval,
  type Page,
  type PageList,
  type ParentRules,
  PX_PER_MM,
  preflightEnabled,
  printedFromDocument,
  printedPageGeometries,
  regionOverflowRefusalEnabled,
  resolveLimits,
  resolveLineNumbers,
  usesPressLayout,
  withLibraryEntries,
} from '@segnavia/format'
import {
  fragmentationCss,
  type HtmlPage,
  isPrintedHtmlPage,
  type PrintedHtmlPage,
  parseDocument,
  printedPageDirection,
  printedSectionBodies,
  printedSectionFlows,
  printedSectionOutlineHtml,
  resolveEdition,
  resolvePrintedPageHtml,
  TARGET_LINKS_CSS,
  targetLinksForIdsHtml,
  withPrintedSectionBodies,
} from '@segnavia/html'
import { type ComposerPageGeometry, composerPageRules, composerParentGeometry } from './book-page-geometries.ts'
import { type BuiltFrameDocument, buildFrameDocument, frameStyleSheets } from './bridge.ts'
import {
  COMPOSE_FAILURE_ATTRIBUTE,
  COMPOSED_ATTRIBUTE,
  COMPOSED_VIEW_PRINT_CSS,
  COMPOSER_SCRIPT,
  composerScript,
  GALLEY_PRINT_CSS,
  type ScreenPresentation,
} from './composer.ts'
import { COMPOSE_PROGRESS_ATTRIBUTE } from './composer-progress.ts'
import { refuseNamedDocumentBrand } from './document-brand-refusal.ts'
import { declaredFontLoads } from './font-load.ts'
import type { LoadedLayoutScript } from './layout.ts'
import { LINE_NUMBER_BASE_CSS, SIDE_NOTE_BASE_CSS } from './line-number-style.ts'
import { PrintedPagesRefusedError, printedPageGeometry } from './printed-page-geometry.ts'

export type { PageOrPrintedInput } from '@segnavia/format'

function onlyImplicitSection(sections: PrintedHtmlPage['printedPages']['sections']) {
  const section = sections[0]
  return sections.length === 1 && section?.implicit === true && !('pages' in section) ? section : undefined
}

export {
  COMPOSE_FAILURE_ATTRIBUTE as PRINTED_PAGE_FAILURE_ATTRIBUTE,
  COMPOSED_ATTRIBUTE as PRINTED_PAGE_COMPOSED_ATTRIBUTE,
} from './composer.ts'
export { PREFLIGHT_ATTRIBUTE } from './composer-preflight.ts'

export { PrintedPagesRefusedError }

function printedPageReplayOptions(options: Parameters<typeof printedPageValueDocument>[1]): {
  overflowRefusal: boolean
  pageList: PageList | undefined
} {
  return { overflowRefusal: regionOverflowRefusalEnabled(options.profile), pageList: options.pageList }
}

function printedMarginSettings(page: PrintedHtmlPage, system: NumberSystem) {
  const lineNumbers = page.printedPages.lineNumbers
  const sideNotes = page.printedPages.sideNotes
  return {
    ...(lineNumbers === undefined ? {} : { lineNumbers: resolveLineNumbers(lineNumbers, system) }),
    ...(sideNotes === undefined ? {} : { sideNotes }),
  }
}

function printedHeightReporting(options: { measure?: boolean; screen?: ScreenPresentation }): boolean | 'body' {
  if (options.measure === true) return true
  return options.screen ? 'body' : false
}

function pageParts(html: string): { head: string; body: string } {
  if (!/<html\b|<body\b/i.test(html)) return { head: '', body: html }
  const head = /<head\b[^>]*>([\s\S]*?)<\/head\s*>/i.exec(html)?.[1] ?? ''
  const body = /<body\b[^>]*>([\s\S]*?)<\/body\s*>/i.exec(html)?.[1] ?? ''
  const safeHead = [...head.matchAll(/<(?:style\b[^>]*>[\s\S]*?<\/style\s*|link\b[^>]*|meta\b[^>]*)>/gi)].map((match) => match[0]).join('')
  return { head: safeHead, body }
}

type PrintedComposerGeometry = ComposerPageGeometry & ReturnType<typeof printedPageGeometry>

function printedComposerGeometries(page: PrintedHtmlPage): PrintedComposerGeometry[] {
  return printedPageGeometries(page).map((geometry, index) => {
    const measured = printedPageGeometry(page, geometry.parents, geometry.paper.width, geometry.paper.height, geometry.name)
    const parents = geometry.parents.map((parent) =>
      composerParentGeometry(parent, { width: measured.paperWidth, height: measured.paperHeight }),
    )
    return {
      ...measured,
      name: geometry.name,
      pageName: bookPageName(index),
      paper: geometry.paper,
      columnGap: geometry.columns.gap * PX_PER_MM,
      columnCount: geometry.columns.count,
      parents,
    }
  })
}

function legacyGeometry(geometry: ReturnType<typeof printedComposerGeometries>[number]) {
  return {
    paperWidth: geometry.paperWidth,
    paperHeight: geometry.paperHeight,
    textWidth: geometry.textWidth,
    textHeight: geometry.textHeight,
    firstHeight: geometry.firstHeight,
    columnGap: 0,
    parents: geometry.parents,
  }
}

function printedSectionParts(sections: PrintedHtmlPage['printedPages']['sections']) {
  return sections.map((section) => printedSectionBodies(section).map(pageParts))
}

function normalizedPrintedSections(sections: PrintedHtmlPage['printedPages']['sections'], parts: ReturnType<typeof printedSectionParts>) {
  return sections.map((section, index) =>
    withPrintedSectionBodies(
      section,
      printedSectionBodies(section).map((html, bodyIndex) => parts[index]?.[bodyIndex]?.body ?? html),
    ),
  )
}

function printedRecordSlots(sections: PrintedHtmlPage['printedPages']['sections']) {
  return Object.fromEntries(sections.map((section) => [section.id, 'pages' in section ? {} : (section.values ?? {})]))
}

function printedGeometryConfig(geometries: ReturnType<typeof printedComposerGeometries>, print: PrintedHtmlPage['print']) {
  if (geometries.length !== 1 || (print && usesPressLayout(print))) return { pageRules: composerPageRules(geometries, print), geometries }
  const geometry = geometries[0] as (typeof geometries)[number]
  return {
    pageRules: `@page{size:${geometry.paper.width}mm ${geometry.paper.height}mm;margin:0}`,
    geometries: [legacyGeometry(geometry)],
  }
}

export function printedPageDocument(
  input: DocumentInput,
  options: Parameters<typeof printedPageValueDocument>[1] & { edition?: string; newId?: NewId },
): string {
  const document = resolveEdition(parseDocument(input, { newId: options.newId }), options.edition)
  refuseNamedDocumentBrand(document, 'printedPageValueDocument')
  return printedPageValueDocument(resolvePrintedPageHtml(printedFromDocument(document)), options)
}

export function printedPageValueDocument(
  source: PrintedHtmlPage | Page | HtmlPage,
  options: {
    nonce: string
    baseCss?: string | undefined
    css?: string | undefined
    csp?: string
    only?: number
    expectedCount?: number
    measure?: boolean
    printBackground?: boolean
    layoutScripts?: readonly LoadedLayoutScript[] | undefined
    screen?: ScreenPresentation
    readyCallback?: string | undefined
    metadata?: DocumentMetadataValue
    limits?: Limits | undefined
    fontFailures?: FontFailure[] | undefined
    origins?: Iterable<OriginApproval> | undefined
    profile?: import('@segnavia/format').PreflightProfile | undefined
    preflightSeed?: import('@segnavia/format').PreflightEntry[] | undefined
    progress?: boolean
    progressCallback?: string
    pageList?: PageList | undefined
  },
): string {
  return buildPrintedPageValueDocument(source, options).html
}

export function buildPrintedPageValueDocument(
  source: PrintedHtmlPage | Page | HtmlPage,
  options: Parameters<typeof printedPageValueDocument>[1],
): BuiltFrameDocument {
  const page = isPrintedHtmlPage(source) ? source : resolvePrintedPageHtml(source)
  const progress = options.progress !== false
  const metadata = options.metadata === undefined ? undefined : DocumentMetadata.parse(options.metadata)
  if (!page.printedPages || !page.print) throw new PrintedPagesRefusedError('A composed page needs printedPages and print.paper.')
  const geometries = printedComposerGeometries(page)
  const direction = printedPageDirection(page)
  const numbering = page.printedPages.numbering ?? defaultPageNumbering(page.lang)
  const limits = resolveLimits(page.limits, options.limits)
  const parentRules: ParentRules = page.printedPages.parentRules
  const geometryConfig = printedGeometryConfig(geometries, page.print)
  const baseCss =
    `${geometryConfig.pageRules}:where(html,body){margin:0!important;padding:0!important}:where(html:not([${COMPOSED_ATTRIBUTE}]),html:not([${COMPOSED_ATTRIBUTE}]) body){block-size:0!important;min-block-size:0!important}:where([data-segnavia-flow]){position:absolute}:where([data-segnavia-pages]){inline-size:${Math.max(...geometries.map((geometry) => geometry.paper.width))}mm}:where([data-segnavia-printed-page]:last-child){break-after:auto}${GALLEY_PRINT_CSS}` +
    `${COMPOSED_VIEW_PRINT_CSS}${LINE_NUMBER_BASE_CSS}${page.printedPages.sideNotes === undefined ? '' : SIDE_NOTE_BASE_CSS}${TARGET_LINKS_CSS}${fragmentationCss(page.printedPages.fragmentation)}${options.baseCss ?? ''}`
  const preflightSeed = [...(options.preflightSeed ?? [])]
  const sheets = frameStyleSheets(
    page.style,
    page.brand,
    baseCss,
    options.profile && preflightEnabled(options.profile) ? { profile: options.profile, entries: preflightSeed } : undefined,
  )
  const config = {
    direction,
    dir: page.dir,
    lang: page.lang,
    geometries: geometryConfig.geometries,
    notesGap: 0,
    orphans: 2,
    widows: 2,
    rectoOpenings: false,
    endnotePlacement: 'chapter',
    variables: withLibraryEntries(LIBRARY_VARIABLES, page.printedPages.variables),
    headTemplates: withLibraryEntries(LIBRARY_HEAD_TEMPLATES, page.printedPages.headTemplates),
    recordSlotsByFlow: printedRecordSlots(page.printedPages.sections),
    pageMarker: 'data-segnavia-printed-page',
    pageAttributes: ['data-segnavia-page-view'],
    refusalSubject: 'The printed page',
    limit: limits.pages,
    limitRefusal: {
      template: limitRefusalTemplate('pages', limits.pages, { pagesSource: limits.pagesSource }),
      placeholder: LIMIT_ACTUAL_PLACEHOLDER,
    },
    only: options.only ?? null,
    expectedCount: options.expectedCount ?? null,
    measure: options.measure ?? false,
    numbering: divisionNumbering(undefined, { frontMatter: numbering, body: numbering }),
    ...printedMarginSettings(page, numbering),
    parentRules,
    fontLoads: declaredFontLoads(page.style?.fonts),
    ...(options.profile && preflightEnabled(options.profile) ? { preflight: options.profile, preflightSeed } : {}),
    ...(options.screen ? { presentation: options.screen } : {}),
    progress,
    ...printedPageReplayOptions(options),
  }
  const json = JSON.stringify(config).replace(/</g, '\\u003c')
  const sections = page.printedPages.sections
  const parts = printedSectionParts(sections)
  const normalizedSections = normalizedPrintedSections(sections, parts)
  const implicit = onlyImplicitSection(sections)
  const builtFlows = implicit
    ? printedSectionOutlineHtml({ ...implicit, html: parts[0]?.[0]?.body ?? '' })
    : printedSectionFlows(normalizedSections, parentRules)
  const flows = implicit
    ? `<div data-segnavia-flow="${implicit.id}" data-segnavia-parent-rules="${JSON.stringify(parentRules).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">${builtFlows.html}</div>`
    : builtFlows.html
  const flow = `<div data-segnavia-galleys>${flows}</div>`
  const body = `${parts
    .flat()
    .map((part) => part.head)
    .join('')}${targetLinksForIdsHtml(builtFlows.destinations)}${flow}<script nonce="${options.nonce}">${composerScript(json)}</script>`
  return buildFrameDocument(body, {
    scripts: 'refuse',
    nonce: options.nonce,
    dir: direction,
    lang: page.lang,
    title: metadata?.title,
    sheets,
    css: options.css,
    csp: options.csp,
    relayKeys: false,
    reportHeight: printedHeightReporting(options),
    readyAfterAttribute: COMPOSED_ATTRIBUTE,
    failureAttribute: COMPOSE_FAILURE_ATTRIBUTE,
    progressAttribute: progress ? COMPOSE_PROGRESS_ATTRIBUTE : undefined,
    progressCallback: options.progressCallback,
    bridgeForHost: true,
    printBackground: options.printBackground,
    readyCallback: options.readyCallback,
    fontFailures: options.fontFailures,
    origins: options.origins,
    layoutScripts: options.layoutScripts,
  })
}

export { COMPOSER_SCRIPT }

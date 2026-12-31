import {
  type BookView,
  type BookViewPagination,
  LIBRARY_HEAD_TEMPLATES,
  LIBRARY_VARIABLES,
  LIMIT_ACTUAL_PLACEHOLDER,
  type Limits,
  limitRefusalTemplate,
  type Plan,
  type PreflightEntry,
  type PreflightProfile,
  preflightEnabled,
  regionOverflowRefusalEnabled,
  resolveLimits,
  resolveLineNumbers,
  withLibraryEntries,
} from '@segnavia/format'
import { applyLanguageStyles } from '@segnavia/html'
import { composerPageGeometries, composerPageRules } from './book-page-geometries.ts'
import { BOOK_LAYOUTS, BOOK_PAGE_ATTRIBUTE, bookPresentationScript, embeddedBookPresentationFunctions } from './book-presentation.ts'
import { type BuiltFrameDocument, buildFrameDocument, frameStyleSheets } from './bridge.ts'
import {
  COMPOSE_FAILURE_ATTRIBUTE,
  COMPOSED_ATTRIBUTE,
  COMPOSED_VIEW_PRINT_CSS,
  composerScript,
  GALLEY_PRINT_CSS,
  type ScreenPresentation,
} from './composer.ts'
import { flowAlignmentScript } from './composer-aligned-lines.ts'
import type { PageSelection } from './composer-dress.ts'
import { COMPOSE_PROGRESS_ATTRIBUTE } from './composer-progress.ts'
import { OUTLINE_HEADING_BASE_CSS } from './composer-tags.ts'
import { declaredFontLoads } from './font-load.ts'
import type { LoadedLayoutScript } from './layout.ts'
import { LINE_NUMBER_BASE_CSS, SIDE_NOTE_BASE_CSS } from './line-number-style.ts'

export interface PaginatedDocumentOptions {
  nonce: string
  fontCss?: string | undefined
  css?: string | undefined
  printBackground?: boolean | undefined
  screen?: Omit<ScreenPresentation, 'reportPlace'> | undefined
  layoutScripts?: readonly LoadedLayoutScript[] | undefined
  limits?: Limits | undefined
  plan?: Plan | undefined
  breaks?: string[] | undefined
  profile?: PreflightProfile | undefined
  preflightSeed?: PreflightEntry[] | undefined
  progress?: boolean | undefined
  progressCallback?: string | undefined
  only?: PageSelection | undefined
  sliceName?: string | undefined
  pageTargets?: Readonly<Record<string, { page: number; division: 'frontMatter' | 'body' }>> | undefined
  flowPixelPhases?: Readonly<Record<string, number>> | undefined
  reportLinks?: boolean | undefined
}

type FlowDocumentOptions = Pick<PaginatedDocumentOptions, 'nonce' | 'fontCss' | 'css' | 'layoutScripts' | 'reportLinks'>

function savedPlanConfig(options: PaginatedDocumentOptions): object {
  return {
    ...(options.plan === undefined ? {} : { plan: options.plan }),
    ...(options.sliceName === undefined ? {} : { sliceName: options.sliceName }),
    ...(options.pageTargets === undefined ? {} : { pageTargets: options.pageTargets }),
    ...(options.flowPixelPhases === undefined ? {} : { flowPixelPhases: options.flowPixelPhases }),
  }
}

export function paginatedViewDocument(view: BookView, pagination: BookViewPagination, options: PaginatedDocumentOptions): string {
  return buildPaginatedViewDocument(view, pagination, options).html
}

function paginatedBaseCss(
  pagination: BookViewPagination,
  geometries: ReturnType<typeof composerPageGeometries>,
  options: Pick<PaginatedDocumentOptions, 'fontCss'>,
): string {
  return (
    composerPageRules(geometries) +
    `:where(html,body){margin:0!important;padding:0!important}` +
    `:where(html:not([${COMPOSED_ATTRIBUTE}]),html:not([${COMPOSED_ATTRIBUTE}]) body){block-size:0!important;min-block-size:0!important}` +
    `:where([data-segnavia-galleys]){position:absolute;inset-block-start:0;inset-inline-start:0}` +
    `:where([data-segnavia-pages]){inline-size:${Math.max(...pagination.geometries.map((item) => item.paper.width))}mm}` +
    `:where([${BOOK_PAGE_ATTRIBUTE}]:last-child){break-after:auto}` +
    GALLEY_PRINT_CSS +
    COMPOSED_VIEW_PRINT_CSS +
    OUTLINE_HEADING_BASE_CSS +
    LINE_NUMBER_BASE_CSS +
    (pagination.sideNotes === undefined ? '' : SIDE_NOTE_BASE_CSS) +
    (options.fontCss ?? '')
  )
}

function frameCarriage({ layoutScripts, reportLinks }: Pick<PaginatedDocumentOptions, 'layoutScripts' | 'reportLinks'>) {
  return { layoutScripts, reportLinks }
}

export function buildPaginatedViewDocument(
  view: BookView,
  pagination: BookViewPagination,
  options: PaginatedDocumentOptions,
): BuiltFrameDocument {
  const progress = options.progress !== false
  const fonts = view.style?.fonts
  const limits = resolveLimits(view.limits, options.limits)
  const geometries = composerPageGeometries(pagination)
  const geometry = geometries[0]
  if (!geometry) throw new Error('A paginated book needs a default page geometry.')
  const baseCss = paginatedBaseCss(pagination, geometries, options)
  const regionProfile = options.profile
  const preflightSeed = [...(options.preflightSeed ?? [])]
  const sheets = frameStyleSheets(view.style, view.brand, baseCss, {
    profile: regionProfile && preflightEnabled(regionProfile) ? regionProfile : undefined,
    entries: preflightSeed,
    styleSets: view.styleSets,
  })
  const config = {
    direction: pagination.direction,
    dir: view.dir,
    lang: view.lang,
    geometries,
    notesGap: 9,
    orphans: pagination.orphans,
    widows: pagination.widows,
    rectoOpenings: pagination.rectoOpenings,
    endnotePlacement: pagination.endnotePlacement,
    variables: withLibraryEntries(LIBRARY_VARIABLES, pagination.variables),
    ...(pagination.outline === undefined ? {} : { outline: pagination.outline }),
    ...(pagination.document === undefined ? {} : { document: pagination.document }),
    headTemplates: withLibraryEntries(LIBRARY_HEAD_TEMPLATES, pagination.headTemplates),
    recordSlotsByFlow: pagination.recordSlotsByFlow ?? {},
    numbering: pagination.numbering,
    ...(pagination.lineNumbers === undefined ? {} : { lineNumbers: resolveLineNumbers(pagination.lineNumbers, pagination.numbering.body) }),
    ...(pagination.sideNotes === undefined ? {} : { sideNotes: pagination.sideNotes }),
    ...(pagination.lineNoteSeries === undefined ? {} : { lineNoteSeries: pagination.lineNoteSeries }),
    limit: limits.pages,
    limitRefusal: {
      template: limitRefusalTemplate('pages', limits.pages, { pagesSource: limits.pagesSource }),
      placeholder: LIMIT_ACTUAL_PLACEHOLDER,
    },
    pageMarker: BOOK_PAGE_ATTRIBUTE,
    refusalSubject: 'The book',
    only: options.only ?? null,
    expectedCount: null,
    measure: false,
    savedPlans: true,
    fontLoads: declaredFontLoads(fonts),
    ...(regionProfile && preflightEnabled(regionProfile) ? { preflight: regionProfile, preflightSeed } : {}),
    ...(options.screen ? { presentation: { ...options.screen, reportPlace: true } } : {}),
    progress,
    overflowRefusal: regionOverflowRefusalEnabled(options.profile),
    ...savedPlanConfig(options),
    ...(options.breaks === undefined ? {} : { breaks: options.breaks }),
  }
  const json = JSON.stringify(config).replace(/</g, '\\u003c')
  const body = `${applyLanguageStyles(view.html, view)}<script nonce="${options.nonce}">${composerScript(json)}</script>`
  return buildFrameDocument(body, {
    scripts: 'refuse',
    nonce: options.nonce,
    dir: pagination.direction,
    lang: view.lang,
    sheets,
    css: options.css,
    relayKeys: false,
    reportHeight: false,
    readyAfterAttribute: COMPOSED_ATTRIBUTE,
    failureAttribute: COMPOSE_FAILURE_ATTRIBUTE,
    progressAttribute: progress ? COMPOSE_PROGRESS_ATTRIBUTE : undefined,
    progressCallback: options.progressCallback,
    bridgeForHost: true,
    printBackground: options.printBackground,
    ...frameCarriage(options),
  })
}

export function flowViewDocument(view: BookView, options: FlowDocumentOptions): string {
  return buildFlowViewDocument(view, options).html
}

export function buildFlowViewDocument(view: BookView, options: FlowDocumentOptions): BuiltFrameDocument {
  if (!view.flow || !view.pagination) throw new Error('A flow frame requires a paginated view built with its flow.')
  const script = `${flowAlignmentScript()}
var BOOK_LAYOUTS=${JSON.stringify(BOOK_LAYOUTS)};
${embeddedBookPresentationFunctions()}
${bookPresentationScript('document', '', JSON.stringify(BOOK_PAGE_ATTRIBUTE))}`
  return buildFrameDocument(`${applyLanguageStyles(view.flow, view)}<script nonce="${options.nonce}">${script}</script>`, {
    scripts: 'refuse',
    nonce: options.nonce,
    dir: view.pagination.direction,
    lang: view.lang,
    sheets: frameStyleSheets(view.style, view.brand, options.fontCss, { styleSets: view.styleSets }),
    css: options.css,
    relayKeys: false,
    reportHeight: false,
    fonts: view.style?.fonts,
    ...frameCarriage(options),
  })
}

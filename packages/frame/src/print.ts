// Printing decks and imposed pages from the browser through frame-based print documents.
// The server instead composes top-level slide renders for its PDF path. The
// browser's print dialog opens once every slide
// has reported itself painted, or once the deadline passes so a slide that
// never reports cannot hold the dialog closed for ever.

import {
  Deck,
  type DocumentInput,
  deckFromDocument,
  deckLimitsExceeded,
  type ImpositionInput,
  type LimitExceeded,
  LimitExceededError,
  type Limits,
  limitExceeded,
  PRESS_GEOMETRY_FIELDS,
  pageOrPrintedFromDocument,
  parseLimits,
  resolveBrand,
} from '@segnavia/format'
import {
  type AsOfInputs,
  fillDeckAsOfBindings,
  fillPageAsOfBindings,
  type HtmlPage,
  parseAsOfInputs,
  parseDocument,
  resolveDayContextsFor,
  resolveEdition,
  resolvePageHtml,
} from '@segnavia/html'
import type { AssetPlacementsOptions as PlacementsOptions } from './board-policy.ts'
import type { BrandsOptions } from './brands.ts'
import { loadLayoutScripts } from './layout.ts'
import { expandFramePages, type MotifsOptions } from './motif-expansion.ts'
import { expandedPagesFontCss, type FontsOptions, resolveNotesFontCss } from './page-fonts.ts'
import { parsePageWidths } from './page-widths.ts'
import { paperBoxSize } from './paper-geometry.ts'
import {
  deckPressSettings,
  type PrintablePagesOptions,
  type PrintOptions,
  paginateNotes,
  placePrintImages,
  printableDeckValue,
  printableDeckValueDocument,
  printableHtmlPagesDocument,
  resolveDeckMedia,
  SLIDES_READY_DEADLINE_MS,
} from './print-document.ts'
import { joinPrintDocuments } from './print-join.ts'
import { PAINT_FALLBACK_MS, waitForAfterPrint, waitForPaint, waitForReadiness } from './print-lifecycle.ts'
import { printDocumentSettled, recordSlotFitMeasurements, slotFitStillPending } from './print-settlement.ts'
import type { PageOrPrintedInput } from './printed-page-document.ts'
import { printedPagesPrintDocument, resolvedPagesImposition } from './printed-pages-print.ts'
import {
  collectSlotPrintCopies,
  EMPTY_SLOTS,
  prepareSlotCollection,
  prepareSlots,
  requiredSlotRefusal,
  type SlotPrintOptions,
  slotFillRefusal,
  unmeasuredSlotRefusal,
} from './slot-render.ts'

export { SLIDES_READY_DEADLINE_MS } from './print-document.ts'

export interface PrintDialogOptions {
  deadlineMs?: number
  // Replaces the print dialog, for a host with its own print path; it is
  // handed the print document's window once every slide is ready.
  print?: (win: Window) => void | Promise<void>
}

export interface BrowserPrintOptions extends Omit<PrintOptions, 'slots'>, PrintDialogOptions, AsOfInputs {
  slots?: SlotPrintOptions
  fonts?: FontsOptions
  placements?: PlacementsOptions
  brands?: BrandsOptions
}

export type BrowserDeckValuePrintOptions = Omit<BrowserPrintOptions, 'edition' | 'brands' | 'newId'>

interface PrintFrameOptions extends PrintDialogOptions {
  width: number
  height: number
  html: string
  slots: typeof EMPTY_SLOTS
  output?: 'print' | 'measure'
  strictFrameReadiness?: boolean
  deadlineAt?: number
  limits?: Limits
  sheets?: number
}

async function printFrame(options: PrintFrameOptions): Promise<void> {
  const host = document.createElement('iframe')
  // Rendered at full size off screen: a hidden or empty frame may never be
  // laid out, and its slides would then never report themselves painted.
  host.style.cssText = `position:fixed;left:-20000px;top:0;width:${options.width}px;height:${options.height}px;border:0;opacity:0;pointer-events:none`
  document.body.append(host)
  let removeImageListeners = () => {}
  try {
    const win = host.contentWindow as Window
    win.document.open()
    win.document.write(options.html)
    win.document.close()
    const frames = [...win.document.querySelectorAll('iframe')]
    const images = [...win.document.querySelectorAll('img')]
    const pendingNaturalImages = [...win.document.querySelectorAll<HTMLImageElement>('[data-segnavia-image-layer] img')].filter(
      (image) => !image.complete,
    )
    const placeAfterLoad = () => placePrintImages(win.document)
    pendingNaturalImages.forEach((image) => {
      image.addEventListener('load', placeAfterLoad)
    })
    removeImageListeners = () => {
      pendingNaturalImages.forEach((image) => {
        image.removeEventListener('load', placeAfterLoad)
      })
    }
    const deadlineAt = options.deadlineAt ?? Date.now() + (options.deadlineMs ?? SLIDES_READY_DEADLINE_MS)
    const deadline = new Promise<void>((resolve) => win.setTimeout(resolve, Math.max(0, deadlineAt - Date.now())))
    const measured = new Map<string, number>()
    const refuseKeys = new Set(
      options.slots.declarations.filter((declaration) => declaration.overflow === 'refuse').map((declaration) => declaration.key),
    )
    // Fit is a separate bridge message from ready. Print waits for every marked
    // refuse report, bounded by the same deadline, so a slow frame cannot print
    // an overflowed refuse slot before its measurement arrives.
    const settled = printDocumentSettled(
      win,
      frames.map((frame) => frame.contentWindow as Window),
      images,
      deadline,
      (fit, lines, page) => {
        recordSlotFitMeasurements(measured, fit)
        options.slots.mergeFit(fit, lines, page)
      },
      () => slotFitStillPending(options.slots.marked, measured, refuseKeys),
    )
    await waitForReadiness([settled, win.document.fonts?.ready ?? Promise.resolve()], deadline)
    if (options.strictFrameReadiness && !(await settled)) {
      throw new Error(
        'The printed pages could not establish that every composed page was ready because parent-page geometry or content composition failed, or page resources did not settle; correct the parent-page geometry or content failure, or wait for its resources, to clear this refusal.',
      )
    }
    const overflowRefusal = requiredSlotRefusal(options.slots.declarations, options.slots.report)
    if (overflowRefusal) throw overflowRefusal
    const measurementRefusal = unmeasuredSlotRefusal(options.slots.declarations, options.slots.report, options.slots.marked, measured)
    if (measurementRefusal) throw measurementRefusal
    if (options.output === 'measure') return
    placePrintImages(win.document)
    const sheetsLimit = options.limits?.sheets
    const pagination = paginateNotes(win.document, sheetsLimit)
    if (sheetsLimit !== undefined && pagination.exceeded)
      throw new LimitExceededError('sheets', pagination.sheets, sheetsLimit, { atLeast: true })
    await waitForPaint(win.requestAnimationFrame.bind(win), Math.max(PAINT_FALLBACK_MS, deadlineAt - Date.now()))
    if (options.print) await options.print(win)
    else {
      win.focus()
      const afterPrint = waitForAfterPrint(win)
      win.print()
      await afterPrint
    }
  } finally {
    removeImageListeners()
    host.remove()
  }
}

export async function preparedDeckPrint(
  input: DocumentInput,
  options: BrowserPrintOptions & { notesSheetFont?: { family: string; css: string } },
  signal: AbortSignal = AbortSignal.any([]),
): Promise<PrintFrameOptions> {
  const document = resolveEdition(parseDocument(input, { newId: options.newId }), options.edition)
  return preparedDeckValuePrint(deckFromDocument(document, await resolveBrand(document, options.brands?.source, signal)), options, signal)
}

export async function preparedDeckValuePrint(
  deck: Deck,
  options: BrowserPrintOptions & { notesSheetFont?: { family: string; css: string } },
  signal: AbortSignal = AbortSignal.any([]),
): Promise<PrintFrameOptions> {
  deckPressSettings(deck, options)
  const resolvedDeck = await resolveDeckMedia(deck, options.placements, 'print', signal)
  const refusal = slotFillRefusal(resolvedDeck.scripts, resolvedDeck.slots, options.slots)
  if (refusal) throw refusal
  const resolvedSlots = await prepareSlots(resolvedDeck.slots, options.slots, signal)
  const requiredRefusal = requiredSlotRefusal(resolvedSlots.declarations, resolvedSlots.report)
  if (requiredRefusal) throw requiredRefusal
  const notesSheetFont =
    options.notesSheetFont ?? (options.layout === 'notes' ? await resolveNotesFontCss(options.notesFont, options.fonts, signal) : undefined)
  const printOptions = { ...options, notesSheetFont }
  const preparedDeck = {
    ...resolvedDeck,
    slides: resolvedDeck.slides.map((slide) =>
      'kind' in slide.content && slide.content.kind === 'html'
        ? { ...slide, content: { ...slide.content, html: resolvedSlots.apply(slide.content.html) } }
        : slide,
    ),
  }
  const layoutScripts = await loadLayoutScripts(
    preparedDeck.slides.flatMap((slide) => ('kind' in slide.content && slide.content.kind === 'html' ? [slide.content.html] : [])).join(''),
  )
  const preparedPrintOptions = { ...printOptions, layoutScripts }
  if (options.imposition) {
    const printable = printableDeckValueDocument(preparedDeck, { ...preparedPrintOptions, imposition: options.imposition })
    return { ...paperBoxSize(printable.imposed.paper), html: printable.html, ...options, slots: resolvedSlots }
  }
  const removedPressFields = Object.fromEntries(PRESS_GEOMETRY_FIELDS.map((field) => [field, undefined]))
  const browserOptions = {
    ...preparedPrintOptions,
    notesPaper: printOptions.notesPaper ? { ...printOptions.notesPaper, ...removedPressFields } : undefined,
  }
  return {
    ...resolvedDeck.size,
    html: printableDeckValue({ ...preparedDeck, print: undefined }, browserOptions),
    ...options,
    slots: resolvedSlots,
  }
}

async function preparedPagesPrint(
  pages: HtmlPage[],
  impositionInput: ImpositionInput | undefined,
  options: BrowserPagesPrintOptions & { deadlineAt?: number },
): Promise<PrintFrameOptions> {
  for (const page of pages) {
    const refusal = slotFillRefusal(page.scripts, page.slots, options.slots)
    if (refusal) throw refusal
  }
  const resolvedSlots = await prepareSlotCollection(
    pages.map((page) => page.slots),
    options.slots,
  )
  const requiredRefusal = requiredSlotRefusal(resolvedSlots.declarations, resolvedSlots.report)
  if (requiredRefusal) throw requiredRefusal
  const filled = pages.map((page) => ({ ...page, html: resolvedSlots.apply(page.html) }))
  const layoutScripts = await loadLayoutScripts(filled.map((page) => page.html).join(''))
  options = { ...options, layoutScripts }
  if (filled.some((page) => page.printedPages)) {
    const printable = await printedPagesPrintDocument(filled, impositionInput, {
      ...options,
      deadlineAt: options.deadlineAt ?? Date.now() + (options.deadlineMs ?? SLIDES_READY_DEADLINE_MS),
    })
    return {
      ...paperBoxSize(printable.paper),
      html: printable.html,
      ...options,
      slots: resolvedSlots,
      sheets: printable.sheets,
      strictFrameReadiness: true,
    }
  }
  const imposition = resolvedPagesImposition(filled, impositionInput)
  const printable = printableHtmlPagesDocument(filled, imposition, options)
  return {
    ...paperBoxSize(printable.imposed.paper),
    html: printable.html,
    ...options,
    slots: resolvedSlots,
    sheets: printable.imposed.papers * printable.imposed.sides,
  }
}

/**
 * The one print the copies become. Each copy was prepared from the caller's options with its own slots and was
 * measured and checked on its own, so the caller's options are not applied again: their raw `fills` would replace
 * the copy's prepared slots. Several copies print as one joined document whose slots were already settled per copy.
 */
export function copiesPrint(copies: readonly PrintFrameOptions[]): PrintFrameOptions {
  const first = copies[0]
  if (!first) throw new RangeError('There is nothing to print. Pass at least one fill, or omit fills, to clear this refusal.')
  if (copies.length === 1) return first
  return {
    ...first,
    html: joinPrintDocuments(copies.map((copy) => copy.html)),
    slots: EMPTY_SLOTS,
    sheets: copies.reduce((total, copy) => total + (copy.sheets ?? 0), 0),
  }
}

export function pagesSheetsExceeded(sheets: number | undefined, limits: Limits | undefined): LimitExceeded | undefined {
  const limit = limits?.sheets
  if (sheets !== undefined && limit !== undefined && sheets > limit) return limitExceeded('sheets', sheets, limit)
  return undefined
}

function refusePagesSheets(options: PrintFrameOptions): void {
  const exceeded = pagesSheetsExceeded(options.sheets, options.limits)
  if (exceeded) throw new LimitExceededError([exceeded])
}

export async function printDeck(input: DocumentInput, options: BrowserPrintOptions = {}): Promise<void> {
  const signal = new AbortController().signal
  const document = resolveEdition(parseDocument(input, { newId: options.newId }), options.edition)
  const authoredDeck = deckFromDocument(document, await resolveBrand(document, options.brands?.source, signal))
  return printLoweredDeck(authoredDeck, options, signal)
}

export async function printDeckValue(deck: Deck, options: BrowserDeckValuePrintOptions = {}): Promise<void> {
  return printLoweredDeck(Deck.parse(deck), options, new AbortController().signal)
}

async function printLoweredDeck(deck: Deck, options: BrowserDeckValuePrintOptions, signal: AbortSignal): Promise<void> {
  options = parseAsOfInputs({ ...options, limits: parseLimits(options.limits, 'host') })
  const contexts = await resolveDayContextsFor([deck], options, options.slots, signal)
  const established = contexts.pages[0]
  deck = established ? fillDeckAsOfBindings(deck, established.day) : deck
  options = { ...options, slots: established?.slots }
  const exceeded = deckLimitsExceeded(deck, options.limits ?? {})
  if (exceeded.length > 0) throw new LimitExceededError(exceeded as [(typeof exceeded)[number], ...typeof exceeded])
  const notesSheetFont = options.layout === 'notes' ? await resolveNotesFontCss(options.notesFont, options.fonts, signal) : undefined
  const preparedOptions = { ...options, notesSheetFont }
  if (!options.slots?.fills) return printFrame(await preparedDeckValuePrint(deck, preparedOptions, signal))
  const copies = await collectSlotPrintCopies(options.slots, async (copySlots) => {
    const prepared = await preparedDeckValuePrint(deck, { ...preparedOptions, slots: copySlots }, signal)
    await printFrame({ ...prepared, output: 'measure' })
    return prepared
  })
  return printFrame(copiesPrint(copies))
}

export interface BrowserPagesPrintOptions extends Omit<PrintablePagesOptions, 'slots'>, PrintDialogOptions, AsOfInputs {
  slots?: SlotPrintOptions
  motifs?: MotifsOptions
  fonts?: FontsOptions
  placements?: PlacementsOptions
  brands?: BrandsOptions
}

export async function printPages(
  pagesInput: PageOrPrintedInput[],
  impositionInput?: ImpositionInput,
  options: BrowserPagesPrintOptions = {},
): Promise<void> {
  options = { ...options, limits: parseLimits(options.limits, 'host'), pageWidths: parsePageWidths(options.pageWidths) }
  const deadlineAt = Date.now() + (options.deadlineMs ?? SLIDES_READY_DEADLINE_MS)
  const signal = new AbortController().signal
  const pageValues = await Promise.all(
    pagesInput.map(async (input) => {
      const document = resolveEdition(parseDocument(input), options.edition)
      return pageOrPrintedFromDocument(document, await resolveBrand(document, options.brands?.source, signal))
    }),
  )
  const contexts = await resolveDayContextsFor(pageValues, options, options.slots, signal)
  const pages = pageValues.map((page) => resolvePageHtml(page, { origins: options.origins }))
  const expanded = await expandFramePages(
    pages,
    options.motifs,
    signal,
    options.placements,
    'print',
    options.pageWidths,
    contexts.pages.map(({ day }) => day),
  )
  const { css: fontCss } = await expandedPagesFontCss(expanded, options.fonts, signal)
  const expandedPages = expanded.map((item, index) => fillPageAsOfBindings(item.page, contexts.pages[index]?.day))
  const preparedOptions = {
    ...options,
    slots: contexts.pages[0]?.slots,
    motifs: undefined,
    fonts: undefined,
    css: `${fontCss}${options.css ?? ''}`,
    deadlineAt,
  }
  if (!options.slots?.fills) {
    const prepared = await preparedPagesPrint(expandedPages, impositionInput, preparedOptions)
    refusePagesSheets(prepared)
    return printFrame(prepared)
  }
  const copies = await collectSlotPrintCopies(options.slots, async (copySlots) => {
    const prepared = await preparedPagesPrint(expandedPages, impositionInput, { ...preparedOptions, slots: copySlots })
    await printFrame({ ...prepared, output: 'measure' })
    return prepared
  })
  const prepared = copiesPrint(copies)
  refusePagesSheets(prepared)
  return printFrame(prepared)
}

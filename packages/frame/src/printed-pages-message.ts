import type { PreflightProfile } from '@segnavia/format'
import { dispatchFontFailures, dispatchPreflight, MESSAGE, messageFrom } from './bridge.ts'
import { dispatchLinkFollow } from './link-follow.ts'
import { type PrintedPaperState, renderPrintedPagesFailure } from './printed-pages-dom.ts'
import { type PrintedSheetState, printedFrameState } from './printed-pages-sheets.ts'

interface PrintedPagesMessageOptions {
  event: MessageEvent
  host: HTMLElement
  papers: Iterable<PrintedPaperState>
  sheets: Iterable<PrintedSheetState> | undefined
  generation: number
  fontFailuresReported: boolean
  profile: PreflightProfile
}

export function handlePrintedPagesMessage(options: PrintedPagesMessageOptions): boolean {
  const state = printedFrameState(options.papers, options.sheets, options.event.source)
  if (!state) return false
  const frame = state.pending?.contentWindow === options.event.source ? state.pending : state.shown
  if (!frame) return false
  const current = Number(frame.dataset.generation) === options.generation
  const message = messageFrom(options.event, frame, options.profile)
  // The visible paper stays usable while a hidden replacement is composed.
  if ((current || frame === state.shown) && dispatchLinkFollow(options.host, message)) return false
  if (!current) return false
  const reportFontFailures = Boolean(message?.failures && !options.fontFailuresReported)
  if (reportFontFailures) dispatchFontFailures(options.host, message)
  if (dispatchPreflight(options.host, message)) return reportFontFailures
  if (message?.type === MESSAGE.composeFailure && message.text) {
    renderPrintedPagesFailure(options.host, new Error(message.text))
    return reportFontFailures
  }
  if (message?.type !== MESSAGE.ready || frame !== state.pending) return reportFontFailures
  state.shown?.remove()
  frame.style.visibility = ''
  state.shown = frame
  state.pending = undefined
  state.document = state.pendingDocument
  state.pendingDocument = undefined
  return reportFontFailures
}

import { trustedFrameMessage } from './frame-document-record.ts'

export interface PageSelection {
  text: string
  pageText: string
}

export const SELECTION_TEXT_LIMIT = 1_000_000

export type SelectionMessage = { selection: PageSelection } | { oversize: true }

export function selectionMessage(event: MessageEvent, frame: HTMLIFrameElement | null, id: number): SelectionMessage | null {
  const trusted = trustedFrameMessage(event, frame)
  if (!trusted) return null
  const data = trusted.data as { type?: unknown; id?: unknown; text?: unknown; pageText?: unknown }
  if (data?.type !== 'segnavia:selection' || data.id !== id || typeof data.text !== 'string' || typeof data.pageText !== 'string')
    return null
  if (data.text.length > SELECTION_TEXT_LIMIT || data.pageText.length > SELECTION_TEXT_LIMIT) return { oversize: true }
  return { selection: { text: data.text, pageText: data.pageText } }
}

export function headingMessage(event: MessageEvent, frame: HTMLIFrameElement | null, id: number): number | null | undefined {
  const trusted = trustedFrameMessage(event, frame)
  if (!trusted) return undefined
  const data = trusted.data as { type?: unknown; id?: unknown; top?: unknown }
  if (
    data?.type !== 'segnavia:heading' ||
    data.id !== id ||
    (data.top !== null && (typeof data.top !== 'number' || !Number.isFinite(data.top)))
  )
    return undefined
  return data.top
}

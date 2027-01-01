import type { Scripts } from '@segnavia/format'

const TOKEN_BYTES = 16

export function randomHex(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(TOKEN_BYTES)), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** A fresh token for one document written into a live frame. */
export function newDocumentToken(): string {
  return randomHex()
}

export interface DocumentReportingOptions {
  scripts: Scripts
  bridge?: boolean | undefined
  documentToken?: string | undefined
  reportLinks?: boolean | undefined
}

export interface DocumentReporting {
  documentToken: string | undefined
  reportLinks: boolean
}

/**
 * Decides the token a document reports with, and whether it reports links. A
 * document that runs author scripts gets no token, because its author could
 * read it, and one without a bridge has nothing to report. Links are reported
 * only with a token, because a host accepts them from no other document.
 */
export function documentReporting(options: DocumentReportingOptions): DocumentReporting {
  const documentToken = options.scripts === 'refuse' && options.bridge !== false ? options.documentToken : undefined
  return { documentToken, reportLinks: documentToken !== undefined && options.reportLinks === true }
}

import type { TextDirection } from '@segnavia/format'
import { firstStrongDirection } from '@segnavia/format'

// Serialized into the diagram page with toString, so it calls only functions that script also embeds.
export function diagramErrorFirstLine(error: unknown): string {
  const message =
    error !== null && typeof error === 'object' && 'message' in error && typeof error.message === 'string' ? error.message : String(error)
  const firstLine = message.split(/\r?\n/, 1)[0]
  return firstLine === undefined || firstLine === '' ? 'Diagram could not be drawn.' : firstLine
}

export function diagramFailureIssue(subject: string, error: unknown): { subject: string; message: string } {
  return { subject: subject || 'diagram', message: diagramErrorFirstLine(error) }
}

export function diagramLabelDirection(text: string): TextDirection {
  return firstStrongDirection(text) ?? 'ltr'
}

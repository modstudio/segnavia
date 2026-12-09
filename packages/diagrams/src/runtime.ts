import type { TextDirection } from '@segnavia/format'
import { firstStrongDirection } from '@segnavia/format'

function hasMessage(value: unknown): value is { message: string } {
  return value !== null && typeof value === 'object' && 'message' in value && typeof value.message === 'string'
}

export function diagramErrorFirstLine(error: unknown): string {
  const message = hasMessage(error) ? error.message : String(error)
  const firstLine = message.split(/\r?\n/, 1)[0]
  return firstLine === undefined || firstLine === '' ? 'Diagram could not be drawn.' : firstLine
}

export function diagramFailureIssue(subject: string, error: unknown): { subject: string; message: string } {
  return { subject: subject || 'diagram', message: diagramErrorFirstLine(error) }
}

export function diagramLabelDirection(text: string): TextDirection {
  return firstStrongDirection(text) ?? 'ltr'
}

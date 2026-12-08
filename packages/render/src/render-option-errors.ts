import { renderIssuePath } from '@segnavia/format'
import type { z } from 'zod'
import { RenderRefusedError } from './errors.ts'
import type { RenderCall } from './renderer.ts'

interface UnknownKeyIssue {
  code: string
  keys?: string[]
  path?: PropertyKey[]
}

export function renderOptionError(call: RenderCall) {
  return (issue: UnknownKeyIssue): string | undefined => {
    if (issue.code !== 'unrecognized_keys' || issue.keys === undefined) return undefined
    const path = issue.path ?? []
    return issue.keys
      .map((key) => `${call} ${renderIssuePath(['options', ...path, key])}: unknown option ${JSON.stringify(key)}; remove it to clear this refusal`)
      .join('; ')
  }
}

export function renderOptionRefusal(error: z.ZodError): RenderRefusedError {
  return new RenderRefusedError(error.issues[0]?.message ?? 'Render options could not be parsed; pass valid options to clear this refusal.')
}

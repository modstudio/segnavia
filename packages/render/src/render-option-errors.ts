import { renderIssuePath } from '@segnavia/format'
import type { z } from 'zod'
import { RenderRefusedError } from './errors.ts'
import type { KnownOptionKeys } from './render-option-keys.ts'
import type { RenderCall } from './renderer.ts'

interface UnknownKeyIssue {
  code: string
  keys?: string[]
  path?: PropertyKey[]
}

export function renderOptionError(call: RenderCall, prefix: readonly PropertyKey[] = []) {
  return (issue: UnknownKeyIssue): string | undefined => {
    if (issue.code !== 'unrecognized_keys' || issue.keys === undefined) return undefined
    const path = issue.path ?? []
    return issue.keys
      .map((key) => `${call} ${renderIssuePath(['options', ...prefix, ...path, key])}: unknown option ${JSON.stringify(key)}; remove it to clear this refusal`)
      .join('; ')
  }
}

export function renderOptionRefusal(error: z.ZodError): RenderRefusedError {
  return new RenderRefusedError(error.issues[0]?.message ?? 'Render options could not be parsed; pass valid options to clear this refusal.')
}

export function refuseUnknownRenderOptions(call: RenderCall, value: unknown, known: KnownOptionKeys): void {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return
  const issues = Object.keys(value)
    .filter((key) => !Object.hasOwn(known, key))
    .map((key) => `${call} ${renderIssuePath(['options', key])}: unknown option ${JSON.stringify(key)}; remove it to clear this refusal`)
  if (issues.length > 0) throw new RenderRefusedError(issues.join('; '))
}

export function refuseUnknownNestedRenderOptions(call: RenderCall, value: unknown, known: KnownOptionKeys, path: readonly PropertyKey[]): void {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return
  const issues = Object.keys(value)
    .filter((key) => !Object.hasOwn(known, key))
    .map((key) => `${call} ${renderIssuePath(['options', ...path, key])}: unknown option ${JSON.stringify(key)}; remove it to clear this refusal`)
  if (issues.length > 0) throw new RenderRefusedError(issues.join('; '))
}

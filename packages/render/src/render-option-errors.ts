import { renderIssuePath } from '@segnavia/format'
import { z } from 'zod'
import { RenderRefusedError } from './errors.ts'
import type { RenderCall } from './renderer.ts'

interface UnknownKeyIssue {
  code: string
  keys?: string[]
  path?: PropertyKey[]
}

export function renderOptionError(call: RenderCall, prefix: readonly PropertyKey[] = []) {
  return (issue: UnknownKeyIssue): string | undefined => {
    if (issue.code !== 'unrecognized_keys' || issue.keys === undefined) return undefined
    const issuePath = issue.path ?? []
    const path = prefix.every((part, index) => issuePath[index] === part) ? issuePath : [...prefix, ...issuePath]
    return issue.keys
      .map(
        (key) =>
          `${call} ${renderIssuePath(['options', ...path, key])}: unknown option ${JSON.stringify(key)}; remove it to clear this refusal`,
      )
      .join('; ')
  }
}

export function unknownFirstRenderObject<const Shape extends z.ZodRawShape>(
  call: RenderCall,
  prefix: readonly PropertyKey[],
  shape: Shape,
  invalidType: string,
  precheck?: (value: Record<string, unknown>) => string | undefined,
) {
  const object = z.strictObject(shape, {
    error: (issue) => (issue.code === 'invalid_type' ? invalidType : renderOptionError(call, prefix)(issue)),
  })
  const known = new Set(Object.keys(shape))
  const schema = z.preprocess((value, ctx) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value
    const keys = Object.keys(value).filter((key) => !known.has(key))
    if (keys.length > 0)
      ctx.addIssue({ code: 'custom', message: renderOptionError(call, prefix)({ code: 'unrecognized_keys', keys }) ?? invalidType })
    else {
      const message = precheck?.(value as Record<string, unknown>)
      if (message !== undefined) ctx.addIssue({ code: 'custom', message })
    }
    return value
  }, object)
  return Object.assign(schema, { shape: object.shape }) as unknown as typeof object
}

export function renderOptionRefusal(error: z.ZodError): RenderRefusedError {
  return new RenderRefusedError(error.issues[0]?.message ?? 'Render options could not be parsed; pass valid options to clear this refusal.')
}

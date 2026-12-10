import { ZodError, z } from 'zod'
import { isRecord } from './closed-object.ts'
import type { Document } from './document.ts'
import { VariableNode } from './document-nodes-book.ts'

export function refusalIssues(result: ReturnType<typeof Document.safeParse>): Array<{ path: PropertyKey[]; message: string }> {
  if (result.success || !(result.error instanceof ZodError)) throw new Error('expected a Zod refusal')
  return result.error.issues.map((issue) => ({ path: [...issue.path], message: issue.message }))
}

function field(record: Record<string, unknown>, name: string): unknown {
  return Object.entries(record).find(([key]) => key === name)?.[1]
}

function unknownArray(value: unknown): unknown[] | undefined {
  const result = z.array(z.unknown()).safeParse(value)
  return result.success ? result.data : undefined
}

export function contentVariablePartSchema(): unknown {
  const schema = z.toJSONSchema(VariableNode, { io: 'input' })
  const branches = unknownArray(isRecord(schema) ? field(schema, 'oneOf') : undefined)
  if (branches === undefined) throw new Error('the variable schema needs union branches')
  const outer = branches.find((branch) => isRecord(branch) && unknownArray(field(branch, 'oneOf')) !== undefined)
  const inner = unknownArray(isRecord(outer) ? field(outer, 'oneOf') : undefined)
  if (inner === undefined) throw new Error('the variable schema needs a nested union')
  const content = inner.find((arm) => {
    const properties = isRecord(arm) ? field(arm, 'properties') : undefined
    const from = isRecord(properties) ? field(properties, 'from') : undefined
    return isRecord(from) && field(from, 'const') === 'content'
  })
  const properties = isRecord(content) ? field(content, 'properties') : undefined
  if (!isRecord(properties)) throw new Error('the variable schema needs a content branch')
  return field(properties, 'part')
}

import { ZodError, z } from 'zod'
import { isRecord } from './closed-object.ts'
import { Document } from './document.ts'
import { VariableNode } from './document-nodes-book.ts'

export function refusalIssues(result: ReturnType<typeof Document.safeParse>) {
  if (result.success || !(result.error instanceof ZodError)) throw new Error('expected a Zod refusal')
  return result.error.issues.map((issue) => ({ path: [...issue.path], message: issue.message }))
}

function field(record: Record<string, unknown>, name: string): unknown {
  return Object.entries(record).find(([key]) => key === name)?.[1]
}

export function contentVariablePartSchema(): unknown {
  const schema = z.toJSONSchema(VariableNode, { io: 'input' })
  const branches = isRecord(schema) ? field(schema, 'oneOf') : undefined
  if (!Array.isArray(branches)) throw new Error('the variable schema needs union branches')
  const outer = branches.find((branch) => isRecord(branch) && Array.isArray(field(branch, 'oneOf')))
  const inner = isRecord(outer) ? field(outer, 'oneOf') : undefined
  if (!Array.isArray(inner)) throw new Error('the variable schema needs a nested union')
  const content = inner.find((arm) => {
    const properties = isRecord(arm) ? field(arm, 'properties') : undefined
    const from = isRecord(properties) ? field(properties, 'from') : undefined
    return isRecord(from) && field(from, 'const') === 'content'
  })
  const properties = isRecord(content) ? field(content, 'properties') : undefined
  if (!isRecord(properties)) throw new Error('the variable schema needs a content branch')
  return field(properties, 'part')
}

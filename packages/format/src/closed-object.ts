import { z } from 'zod'

export type Defined<T extends object> = {
  [Key in keyof T as undefined extends T[Key] ? never : Key]: T[Key]
} & {
  [Key in keyof T as undefined extends T[Key] ? Key : never]?: Exclude<T[Key], undefined>
}

export function defined<T extends object>(value: T): Defined<T>
export function defined(value: object): object {
  return Object.fromEntries(Object.entries(value).filter(([, field]) => field !== undefined))
}

export function withoutFields<T extends object, const Keys extends readonly (keyof T)[]>(value: T, keys: Keys): Omit<T, Keys[number]>
export function withoutFields(value: object, keys: readonly PropertyKey[]): object {
  return Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)))
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function isUnknownArray(value: unknown): value is unknown[] {
  return Array.isArray(value)
}

export function includes<const Values extends readonly unknown[]>(values: Values, value: unknown): value is Values[number] {
  return values.some((candidate) => candidate === value)
}

export function renderIssuePath(path: readonly PropertyKey[]): string {
  return path.reduce<string>((rendered, part) => {
    if (typeof part === 'number') return `${rendered}[${String(part)}]`
    const name = String(part)
    return rendered.length === 0 ? name : `${rendered}.${name}`
  }, '')
}

type UnknownKeyRemedies = Readonly<Record<string, string>>

function unknownKeyRemedy(keys: readonly string[], remedies: UnknownKeyRemedies): string {
  const onlyKey = keys.length === 1 ? keys[0] : undefined
  if (onlyKey !== undefined) return remedies[onlyKey] ?? 'remove it'
  if (!keys.some((key) => remedies[key] !== undefined)) return 'remove them'
  return keys
    .map((key) => {
      const remedy = remedies[key]
      return remedy === undefined ? `remove "${key}"` : remedy.replace(' it ', ` "${key}" `)
    })
    .join(' and ')
}

interface UnknownKeyIssue {
  code: string
  keys?: string[] | undefined
  path?: PropertyKey[] | undefined
}

function unknownKeyMessage(issue: UnknownKeyIssue, remedies: UnknownKeyRemedies): string | undefined {
  if (issue.code !== 'unrecognized_keys' || issue.keys === undefined) return undefined
  const keys = issue.keys
  const issuePath = issue.path ?? []
  const renderedPath = renderIssuePath(issuePath)
  const subject = keys.length === 1 ? `unknown key "${String(keys[0])}"` : `unknown keys ${keys.map((key) => `"${key}"`).join(', ')}`
  const onlyKey = keys.length === 1 ? keys[0] : undefined
  const path = onlyKey === undefined ? renderedPath : renderIssuePath([...issuePath, onlyKey])
  const location = path.length === 0 ? '' : `${path}: `
  return (
    `${location}${subject}; the model does not define ${keys.length === 1 ? 'it' : 'them'} here; ` +
    `${unknownKeyRemedy(keys, remedies)} to clear this refusal`
  )
}

export function closedObject<const Shape extends z.core.$ZodShape>(shape: Shape, remedies: UnknownKeyRemedies = {}): z.ZodObject<Shape> {
  return z.strictObject(shape, { error: (issue) => unknownKeyMessage(issue, remedies) })
}

import { spyOn } from 'bun:test'

type FetchReply = Response | Promise<Response>

function requestUrl(input: string | URL | Request): string {
  if (typeof input === 'string') return input
  return input instanceof URL ? input.href : input.url
}

export function installFetch(handler: (url: string, init: RequestInit) => FetchReply): void {
  const replacement = Object.assign(
    async (input: string | URL | Request, init?: RequestInit) => handler(requestUrl(input), init ?? {}),
    { preconnect: globalThis.fetch.preconnect },
  )
  spyOn(globalThis, 'fetch').mockImplementation(replacement)
}

export function requestJson(init: RequestInit): unknown {
  if (typeof init.body !== 'string') throw new Error('Expected a JSON request body.')
  return JSON.parse(init.body)
}

export function jsonRecord(init: RequestInit): Record<string, unknown> {
  const value = requestJson(init)
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected a JSON object request body.')
  return Object.fromEntries(Object.entries(value))
}

export function stringField(value: unknown, field: string): string {
  const fieldValue: unknown = value === null || typeof value !== 'object' ? undefined : Reflect.get(value, field)
  if (typeof fieldValue !== 'string') {
    throw new Error(`Expected string field ${field}.`)
  }
  return fieldValue
}

export function arrayField(value: unknown, field: string): unknown[] {
  const fieldValue: unknown = value === null || typeof value !== 'object' ? undefined : Reflect.get(value, field)
  if (!Array.isArray(fieldValue)) {
    throw new Error(`Expected array field ${field}.`)
  }
  return fieldValue
}

export function numberField(value: unknown, field: string): number {
  const fieldValue: unknown = value === null || typeof value !== 'object' ? undefined : Reflect.get(value, field)
  if (typeof fieldValue !== 'number') throw new Error(`Expected number field ${field}.`)
  return fieldValue
}

export async function rejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => new Error('Expected the promise to reject.'),
    (error: unknown) => error,
  )
}

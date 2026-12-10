import { expect } from 'bun:test'

export function expectDefined<T>(value: T): asserts value is NonNullable<T> {
  expect(value).toBeDefined()
  expect(value).not.toBeNull()
}

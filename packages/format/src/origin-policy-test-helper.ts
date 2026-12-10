import { expect } from 'bun:test'
import type { OriginDecision } from './origin-policy.ts'

export function expectRefused(decision: OriginDecision): asserts decision is Extract<OriginDecision, { allowed: false }> {
  expect(decision.allowed).toBe(false)
}

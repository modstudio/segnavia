import { describe, expect, test } from 'bun:test'
import { type OriginApproval, originDecision } from './origin-policy.ts'
import { expectRefused } from './origin-policy-test-helper.ts'

describe('origin policy refusal ownership', () => {
  const approvals: OriginApproval[] = [{ origin: 'https://assets.example', kinds: ['image'], pathname: '/approved' }]
  test.each<[string, ReturnType<typeof originDecision>, 'author' | 'host']>([
    ['not absolute', originDecision('images/a.png', 'image', [], false), 'author'],
    ['not https', originDecision('http://assets.example/a.png', 'image', [], false), 'author'],
    ['origin not approved', originDecision('https://outside.example/a.png', 'image', [], false), 'host'],
    ['opaque', originDecision('data:image/png,x', 'image', [], false), 'author'],
    ['encoded separator', originDecision('https://assets.example/approved/a%2Fb.png', 'image', approvals, false), 'author'],
    ['outside prefixes', originDecision('https://assets.example/outside/a.png', 'image', approvals, false), 'host'],
    ['unversioned script', originDecision('https://cdn.jsdelivr.net/npm/example/index.js', 'script', [], true), 'author'],
  ])('identifies who can act on the %s refusal advice variant', (_variant, decision, adviceFor) => {
    expectRefused(decision)
    expect(decision.refusal.adviceFor).toBe(adviceFor)
  })
})

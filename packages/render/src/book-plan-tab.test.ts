import { expect, test } from 'bun:test'
import { parseBookFlowPixelPhases, parseBookPlanTargets } from './book-plan-tab.ts'

test('maps composed target ids to their whole-plan pages and divisions', () => {
  expect(parseBookPlanTargets('{"later-heading":{"page":12,"division":"body"}}', 20)).toEqual({
    'later-heading': { page: 12, division: 'body' },
  })
})

test('bounds composed target ids, pages, divisions, and entry count', () => {
  expect(() => parseBookPlanTargets(JSON.stringify({ ['x'.repeat(257)]: { page: 1, division: 'body' } }), 20)).toThrow()
  expect(() => parseBookPlanTargets('{"later":{"page":21,"division":"body"}}', 20)).toThrow()
  expect(() => parseBookPlanTargets('{"later":{"page":1,"division":"a-division-name-that-is-over-thirty-two-characters"}}', 20)).toThrow()
  const tooMany = Object.fromEntries(Array.from({ length: 10_001 }, (_, index) => [`id-${String(index)}`, { page: 1, division: 'body' }]))
  expect(() => parseBookPlanTargets(JSON.stringify(tooMany), 20)).toThrow('at most 10000 page targets')
})

test('bounds composed flow pixel phases', () => {
  expect(parseBookFlowPixelPhases('{"part-one":0.375}')).toEqual({ 'part-one': 0.375 })
  expect(() => parseBookFlowPixelPhases(JSON.stringify({ ['x'.repeat(257)]: 0.5 }))).toThrow()
  expect(() => parseBookFlowPixelPhases('{"part-one":-0.1}')).toThrow()
  expect(() => parseBookFlowPixelPhases('{"part-one":1}')).toThrow()
})

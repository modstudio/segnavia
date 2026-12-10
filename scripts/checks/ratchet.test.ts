import { describe, expect, test } from 'bun:test'
import { type RatchetChange, ratchetDecision, type StrictFinding } from './ratchet.ts'

const change = (paths: string[] = [], renames: [string, string][] = []): RatchetChange => ({
  changedPaths: new Set(paths),
  renames: new Map(renames),
})

const finding = (path: string, line = 4, message = 'Unsafe value 12 is assigned.'): StrictFinding => ({
  path,
  line,
  rule: '@typescript-eslint/no-unsafe-assignment',
  message,
})

const measured = (path: string, measure: number, rule = 'max-lines', symbol?: string): StrictFinding => ({
  path,
  line: 10,
  rule,
  message: `File has ${String(measure)} lines. Maximum allowed is 300.`,
  measure,
  ...(rule === 'max-lines' ? { fileLevel: true as const } : {}),
  ...(symbol === undefined ? {} : { symbol }),
})

describe('strict finding ratchet', () => {
  test('refuses an introduced finding', () => {
    const introduced = finding('source.ts')
    expect(ratchetDecision({ base: [], head: [introduced], change: change(['source.ts']) })).toEqual([
      { ...introduced, reason: 'introduced' },
    ])
  })

  test('allows unchanged findings at another line and removed findings', () => {
    expect(
      ratchetDecision({
        base: [finding('source.ts'), finding('removed.ts')],
        head: [finding('source.ts', 80)],
        change: change(['source.ts', 'removed.ts']),
      }),
    ).toEqual([])
  })

  test('allows a reworded finding on the same line of an untouched file', () => {
    expect(
      ratchetDecision({
        base: [finding('source.ts', 4, 'Type starts with slots.')],
        head: [finding('source.ts', 4, 'Type starts with labels.')],
        change: change(),
      }),
    ).toEqual([])
  })

  test('refuses a reworded finding on a different line of an untouched file', () => {
    const reworded = finding('source.ts', 5, 'Type starts with labels.')
    expect(
      ratchetDecision({
        base: [finding('source.ts', 4, 'Type starts with slots.')],
        head: [reworded],
        change: change(),
      }),
    ).toEqual([{ ...reworded, reason: 'introduced' }])
  })

  test('refuses a reworded finding in a changed file', () => {
    const reworded = finding('source.ts', 4, 'Type starts with labels.')
    expect(
      ratchetDecision({
        base: [finding('source.ts', 4, 'Type starts with slots.')],
        head: [reworded],
        change: change(['source.ts']),
      }),
    ).toEqual([{ ...reworded, reason: 'introduced' }])
  })

  test('does not allow one base finding to excuse two reworded head findings', () => {
    const first = finding('source.ts', 4, 'Type starts with labels.')
    const second = finding('source.ts', 4, 'Type starts with fonts.')
    expect(
      ratchetDecision({
        base: [finding('source.ts', 4, 'Type starts with slots.')],
        head: [first, second],
        change: change(),
      }),
    ).toEqual([{ ...second, reason: 'introduced' }])
  })

  test('carries findings through a rename', () => {
    expect(
      ratchetDecision({
        base: [finding('old.ts')],
        head: [finding('new.ts')],
        change: change(['old.ts', 'new.ts'], [['new.ts', 'old.ts']]),
      }),
    ).toEqual([])
  })

  test('allows a measured finding to hold or shrink', () => {
    const base = [measured('source.ts', 340)]
    expect(ratchetDecision({ base, head: base, change: change(['source.ts']) })).toEqual([])
    expect(ratchetDecision({ base, head: [measured('source.ts', 320)], change: change(['source.ts']) })).toEqual([])
  })

  test('refuses a grown measured finding with its old measure', () => {
    const grown = measured('source.ts', 360)
    expect(ratchetDecision({ base: [measured('source.ts', 340)], head: [grown], change: change(['source.ts']) })).toEqual([
      { ...grown, reason: 'grew', previousMeasure: 340 },
    ])
  })

  test('pairs symbols before assigning remaining measures', () => {
    const rule = 'max-lines-per-function'
    const baz = measured('source.ts', 70, rule, 'baz')
    const head = [measured('source.ts', 60, rule, 'foo'), measured('source.ts', 50, rule, 'bar'), baz]
    expect(
      ratchetDecision({
        base: [measured('source.ts', 60, rule, 'foo'), measured('source.ts', 55, rule, 'bar')],
        head,
        change: change(['source.ts']),
      }),
    ).toEqual([{ ...baz, reason: 'introduced' }])
  })

  test('refuses a new over-cap file', () => {
    const added = measured('added.ts', 320)
    expect(ratchetDecision({ base: [], head: [added], change: change(['added.ts']) })).toEqual([{ ...added, reason: 'introduced' }])
  })

  test('allows a non-measured finding moved between changed files', () => {
    expect(
      ratchetDecision({
        base: [finding('first.ts')],
        head: [finding('second.ts')],
        change: change(['first.ts', 'second.ts']),
      }),
    ).toEqual([])
  })

  test('allows a function measure moved without growing', () => {
    const rule = 'max-lines-per-function'
    expect(
      ratchetDecision({
        base: [measured('first.ts', 70, rule, 'render')],
        head: [measured('second.ts', 60, rule, 'render')],
        change: change(['first.ts', 'second.ts']),
      }),
    ).toEqual([])
  })

  test('still refuses file-level max-lines moved to a new file', () => {
    const moved = measured('second.ts', 320)
    expect(
      ratchetDecision({
        base: [measured('first.ts', 340)],
        head: [moved],
        change: change(['first.ts', 'second.ts']),
      }),
    ).toEqual([{ ...moved, reason: 'introduced' }])
  })

  test('uses finding metadata rather than a rule name for file-level move policy', () => {
    const moved = { ...measured('second.ts', 320, 'future-file-measure'), fileLevel: true as const }
    const original = { ...measured('first.ts', 340, 'future-file-measure'), fileLevel: true as const }
    expect(ratchetDecision({ base: [original], head: [moved], change: change(['first.ts', 'second.ts']) })).toEqual([
      { ...moved, reason: 'introduced' },
    ])
  })
})

import { describe, expect, test } from 'bun:test'
import type { ChangedLines } from './diff-lines.ts'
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

const changedLines = (added: [string, number[]][] = [], modified: [string, number[]][] = []): ChangedLines => ({
  added: new Map(added.map(([path, lines]) => [path, new Set(lines)])),
  modified: new Map(modified.map(([path, lines]) => [path, new Set(lines)])),
})

const refusals = (input: Omit<Parameters<typeof ratchetDecision>[0], 'lines'>) =>
  ratchetDecision({ ...input, lines: changedLines() }).introduced

describe('strict finding ratchet', () => {
  test('refuses an introduced finding', () => {
    const introduced = finding('source.ts')
    expect(refusals({ base: [], head: [introduced], change: change(['source.ts']) })).toEqual([{ ...introduced, reason: 'introduced' }])
  })

  test('allows unchanged findings at another line and removed findings', () => {
    expect(
      refusals({
        base: [finding('source.ts'), finding('removed.ts')],
        head: [finding('source.ts', 80)],
        change: change(['source.ts', 'removed.ts']),
      }),
    ).toEqual([])
  })

  test('allows a reworded finding on the same line of an untouched file', () => {
    expect(
      refusals({
        base: [finding('source.ts', 4, 'Type starts with slots.')],
        head: [finding('source.ts', 4, 'Type starts with labels.')],
        change: change(),
      }),
    ).toEqual([])
  })

  test('refuses a reworded finding on a different line of an untouched file', () => {
    const reworded = finding('source.ts', 5, 'Type starts with labels.')
    expect(
      refusals({
        base: [finding('source.ts', 4, 'Type starts with slots.')],
        head: [reworded],
        change: change(),
      }),
    ).toEqual([{ ...reworded, reason: 'introduced' }])
  })

  test('refuses a reworded finding in a changed file', () => {
    const reworded = finding('source.ts', 4, 'Type starts with labels.')
    expect(
      refusals({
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
      refusals({
        base: [finding('source.ts', 4, 'Type starts with slots.')],
        head: [first, second],
        change: change(),
      }),
    ).toEqual([{ ...second, reason: 'introduced' }])
  })

  test('carries findings through a rename', () => {
    expect(
      refusals({
        base: [finding('old.ts')],
        head: [finding('new.ts')],
        change: change(['old.ts', 'new.ts'], [['new.ts', 'old.ts']]),
      }),
    ).toEqual([])
  })

  test('allows a measured finding to hold or shrink', () => {
    const base = [measured('source.ts', 340)]
    expect(refusals({ base, head: base, change: change(['source.ts']) })).toEqual([])
    expect(refusals({ base, head: [measured('source.ts', 320)], change: change(['source.ts']) })).toEqual([])
  })

  test('refuses a grown measured finding with its old measure', () => {
    const grown = measured('source.ts', 360)
    expect(refusals({ base: [measured('source.ts', 340)], head: [grown], change: change(['source.ts']) })).toEqual([
      { ...grown, reason: 'grew', previousMeasure: 340 },
    ])
  })

  test('pairs symbols before assigning remaining measures', () => {
    const rule = 'max-lines-per-function'
    const baz = measured('source.ts', 70, rule, 'baz')
    const head = [measured('source.ts', 60, rule, 'foo'), measured('source.ts', 50, rule, 'bar'), baz]
    expect(
      refusals({
        base: [measured('source.ts', 60, rule, 'foo'), measured('source.ts', 55, rule, 'bar')],
        head,
        change: change(['source.ts']),
      }),
    ).toEqual([{ ...baz, reason: 'introduced' }])
  })

  test('refuses a new over-cap file', () => {
    const added = measured('added.ts', 320)
    expect(refusals({ base: [], head: [added], change: change(['added.ts']) })).toEqual([{ ...added, reason: 'introduced' }])
  })

  test('allows a non-measured finding moved between changed files', () => {
    expect(
      refusals({
        base: [finding('first.ts')],
        head: [finding('second.ts')],
        change: change(['first.ts', 'second.ts']),
      }),
    ).toEqual([])
  })

  test('allows a function measure moved without growing', () => {
    const rule = 'max-lines-per-function'
    expect(
      refusals({
        base: [measured('first.ts', 70, rule, 'render')],
        head: [measured('second.ts', 60, rule, 'render')],
        change: change(['first.ts', 'second.ts']),
      }),
    ).toEqual([])
  })

  test('still refuses file-level max-lines moved to a new file', () => {
    const moved = measured('second.ts', 320)
    expect(
      refusals({
        base: [measured('first.ts', 340)],
        head: [moved],
        change: change(['first.ts', 'second.ts']),
      }),
    ).toEqual([{ ...moved, reason: 'introduced' }])
  })

  test('uses finding metadata rather than a rule name for file-level move policy', () => {
    const moved = { ...measured('second.ts', 320, 'future-file-measure'), fileLevel: true as const }
    const original = { ...measured('first.ts', 340, 'future-file-measure'), fileLevel: true as const }
    expect(refusals({ base: [original], head: [moved], change: change(['first.ts', 'second.ts']) })).toEqual([
      { ...moved, reason: 'introduced' },
    ])
  })
})

describe('strict finding ratchet by changed line', () => {
  const source = change(['source.ts'])

  test('refuses a finding on an added line that a fix would otherwise pay for', () => {
    const added = finding('source.ts', 20)
    expect(
      ratchetDecision({
        base: [finding('source.ts', 4)],
        head: [added],
        change: source,
        lines: changedLines([['source.ts', [20]]]),
      }),
    ).toEqual({ introduced: [{ ...added, reason: 'introduced' }], advisory: [] })
  })

  test('leaves the base budget to the old finding beside a new one on an added line', () => {
    const added = finding('source.ts', 2)
    const old = finding('source.ts', 5)
    expect(
      ratchetDecision({ base: [finding('source.ts', 4)], head: [added, old], change: source, lines: changedLines([['source.ts', [2]]]) })
        .introduced,
    ).toEqual([{ ...added, reason: 'introduced' }])
  })

  test('does not excuse a finding on an added line as moved from another file', () => {
    const added = finding('second.ts', 4)
    expect(
      ratchetDecision({
        base: [finding('first.ts')],
        head: [added],
        change: change(['first.ts', 'second.ts']),
        lines: changedLines([['second.ts', [4]]]),
      }).introduced,
    ).toEqual([{ ...added, reason: 'introduced' }])
  })

  test('advises an existing finding on a modified line without refusing it', () => {
    const touched = finding('source.ts', 4)
    expect(ratchetDecision({ base: [touched], head: [touched], change: source, lines: changedLines([], [['source.ts', [4]]]) })).toEqual({
      introduced: [],
      advisory: [touched],
    })
  })

  test('advises nothing for a new file', () => {
    const added = finding('added.ts')
    expect(
      ratchetDecision({ base: [], head: [added], change: change(['added.ts']), lines: changedLines([['added.ts', [4]]]) }).advisory,
    ).toEqual([])
  })

  test('holds a measured finding on an added line to may-not-grow', () => {
    const rule = 'max-lines-per-function'
    const base = [measured('source.ts', 70, rule, 'render')]
    const lines = changedLines([['source.ts', [10]]])
    const held = measured('source.ts', 70, rule, 'render')
    const grown = measured('source.ts', 80, rule, 'render')
    expect(ratchetDecision({ base, head: [held], change: source, lines })).toEqual({ introduced: [], advisory: [] })
    expect(ratchetDecision({ base, head: [grown], change: source, lines }).introduced).toEqual([
      { ...grown, reason: 'grew', previousMeasure: 70 },
    ])
  })
})

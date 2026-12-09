import { describe, expect, test } from 'bun:test'
import { parseEslintReport, parseTypescriptReport, strictRootsForChanges, strictTypesFailed } from './strict-reports.ts'

describe('strict report parsers', () => {
  test('parses ESLint JSON with a measured finding', () => {
    const raw = JSON.stringify([
      {
        filePath: '/repo/scripts/large.ts',
        messages: [
          {
            ruleId: 'max-lines',
            severity: 2,
            message: 'File has too many lines (312). Maximum allowed is 300.',
            line: 313,
            column: 1,
          },
        ],
        errorCount: 1,
        warningCount: 0,
        fatalErrorCount: 0,
        fixableErrorCount: 0,
        fixableWarningCount: 0,
        usedDeprecatedRules: [],
      },
    ])
    expect(parseEslintReport(raw, '/repo')).toEqual([
      {
        path: 'scripts/large.ts',
        line: 313,
        rule: 'max-lines',
        message: 'File has too many lines (312). Maximum allowed is 300.',
        measure: 312,
        fileLevel: true,
      },
    ])
  })

  test('parses only tsc diagnostics belonging to the requested root', () => {
    const raw = [
      'scripts/check.ts(12,3): error TS2322: Type string is not assignable to number.',
      'packages/format/src/index.ts(4,1): error TS7006: Parameter value implicitly has an any type.',
    ].join('\n')
    expect(parseTypescriptReport(raw, 'scripts', '/repo')).toEqual([
      {
        path: 'scripts/check.ts',
        line: 12,
        rule: 'TS2322',
        message: 'Type string is not assignable to number.',
      },
    ])
  })

  test('fails strict types for a diagnostic in a strict root', () => {
    const raw = 'packages/react/src/index.ts(12,3): error TS2322: Type string is not assignable to number.'
    expect(strictTypesFailed(raw, 2, ['packages/react'], '/repo')).toBe(true)
  })

  test('passes strict types for diagnostics only outside strict roots', () => {
    const raw = 'packages/format/src/index.ts(4,1): error TS7006: Parameter value implicitly has an any type.'
    expect(strictTypesFailed(raw, 2, ['packages/react'], '/repo')).toBe(false)
  })

  test('fails strict types when tsc fails without a parsable diagnostic', () => {
    expect(strictTypesFailed('tsc crashed', 1, ['packages/react'], '/repo')).toBe(true)
  })

  test('selects changed roots and their transitive importers for branch scope', () => {
    const staged = strictRootsForChanges(['packages/format/src/index.ts'], false)
    const branch = strictRootsForChanges(['packages/format/src/index.ts'], true)
    expect(staged).toEqual(['packages/format'])
    expect(branch).toContain('packages/layout')
    expect(branch).toContain('packages/frame')
    expect(branch).toContain('packages/capture')
  })
})

import { describe, expect, test } from 'bun:test'
import { countProblems, formatStrictProbeReport, typescriptErrorCodes, typescriptProbeFailed } from './strict-probe-report.ts'

describe('strict probe report', () => {
  test('counts problems by descending frequency and then label', () => {
    expect(countProblems(['max-len', 'z-rule', 'max-len', 'a-rule'])).toEqual([
      { label: 'max-len', count: 2 },
      { label: 'a-rule', count: 1 },
      { label: 'z-rule', count: 1 },
    ])
  })

  test('keeps only TypeScript diagnostics located under the requested root', () => {
    const output = [
      'packages/layout/src/a.ts(1,2): error TS2375: inside',
      'packages/format/src/b.ts(2,3): error TS4111: outside',
      '/repo/packages/layout/src/c.ts(3,4): error TS7006: inside absolute',
    ].join('\n')
    expect(typescriptErrorCodes(output, '/repo/packages/layout', '/repo')).toEqual(['TS2375', 'TS7006'])
  })

  test('fails the probe for a TypeScript diagnostic without a file location', () => {
    expect(typescriptProbeFailed("error TS5023: Unknown compiler option 'broken'.", 2)).toBe(true)
  })

  test('formats both sections and their totals', () => {
    expect(
      formatStrictProbeReport({
        root: 'packages/format',
        eslint: [{ label: 'max-len', count: 737 }],
        typescript: [
          { label: 'TS2375', count: 146 },
          { label: 'TS4111', count: 128 },
        ],
      }),
    ).toBe(`Strict probe: packages/format

ESLint problems by rule
  737  max-len
  Total: 737

TypeScript problems by code
  146  TS2375
  128  TS4111
  Total: 274`)
  })
})

import { describe, expect, test } from 'bun:test'
import { countProblems, formatStrictProbeReport, typescriptErrorCodes } from './strict-probe-report.ts'

describe('strict probe report', () => {
  test('counts problems by descending frequency and then label', () => {
    expect(countProblems(['max-len', 'z-rule', 'max-len', 'a-rule'])).toEqual([
      { label: 'max-len', count: 2 },
      { label: 'a-rule', count: 1 },
      { label: 'z-rule', count: 1 },
    ])
    expect(typescriptErrorCodes('a.ts(1,2): error TS2375: bad\nb.ts(2,3): error TS4111: worse')).toEqual(['TS2375', 'TS4111'])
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

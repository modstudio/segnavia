import { describe, expect, test } from 'bun:test'
import { ESLint } from 'eslint'
import type { Linter } from 'eslint'
import { eslintConfig } from '../../eslint.config.ts'

const root = new URL('../..', import.meta.url).pathname

describe('strict ESLint config', () => {
  test('applies typed and bun:test rules only under a strict root', async () => {
    const eslint = new ESLint({
      cwd: root,
      overrideConfigFile: true,
      overrideConfig: eslintConfig(['fixtures']) as Linter.Config[],
      warnIgnored: false,
    })
    const source = 'function value(input: unknown) { return input as object }\nvalue({})\n'
    const testSource = [
      "import { describe, expect, mock, test } from 'bun:test'",
      "describe('outer', () => {",
      "  describe('inner', () => {",
      "    test('value', () => {",
      '      const fake = mock(() => 1)',
      `      // eslint-${'disable'}-next-line @typescript-eslint/no-unsafe-call`,
      '      expect(fake()).toBeDefined()',
      '    })',
      '  })',
      '})',
    ].join('\n')

    const [sourceResult] = await eslint.lintText(source, { filePath: 'fixtures/eslint-strict/source.ts' })
    const [testResult] = await eslint.lintText(testSource, { filePath: 'fixtures/eslint-strict/source.test.ts' })
    const [outsideResult] = await eslint.lintText(source, { filePath: 'architecture.ts' })

    expect(sourceResult?.messages.map((message) => message.ruleId)).toContain('@typescript-eslint/consistent-type-assertions')
    expect(testResult?.messages.map((message) => message.ruleId)).toEqual(
      expect.arrayContaining([null, 'jest/max-nested-describe', 'jest/no-restricted-matchers', 'no-restricted-imports']),
    )
    expect(outsideResult?.messages ?? []).toEqual([])
  })
})

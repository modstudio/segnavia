import { describe, expect, test } from 'bun:test'
import type { Linter } from 'eslint'
import { ESLint } from 'eslint'
import { eslintConfig } from '../../eslint.config.ts'
import { selectChangedStrictSourceFiles } from './strict-files.ts'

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
    const inlineConfigComment = `// eslint-${'disable'}-next-line @typescript-eslint/no-unsafe-call`
    const testSource = [
      "import { describe, expect, mock, test } from 'bun:test'",
      "describe('outer', () => {",
      "  describe('inner', () => {",
      "    test('value', () => {",
      '      const fake = mock(() => 1)',
      `      ${inlineConfigComment}`,
      '      expect(fake()).toBeDefined()',
      '    })',
      '  })',
      '})',
    ].join('\n')

    const [sourceResult] = await eslint.lintText(source, { filePath: 'fixtures/eslint-strict/source.ts' })
    const [testResult] = await eslint.lintText(testSource, { filePath: 'fixtures/eslint-strict/source.test.ts' })
    const [outsideResult] = await eslint.lintText(source, { filePath: 'architecture.ts' })

    expect(sourceResult?.messages.map((message) => message.ruleId).sort()).toEqual(['@typescript-eslint/consistent-type-assertions'])
    expect(testResult?.messages.map((message) => message.ruleId).sort()).toEqual([
      'jest/max-nested-describe',
      'jest/no-restricted-matchers',
      'no-restricted-imports',
      'no-warning-comments',
      null,
    ])
    expect(testResult?.messages.find((message) => message.ruleId === null)?.message).toBe(
      `'${inlineConfigComment}' has no effect because you have 'noInlineConfig' setting in your config.`,
    )
    expect(outsideResult?.messages ?? []).toEqual([])
  })

  test('selects changed strict source files without selecting built declarations', () => {
    expect(selectChangedStrictSourceFiles(['packages/format/dist/probe.d.ts', 'packages/format/src/index.ts'], ['packages/format'])).toEqual([
      'packages/format/src/index.ts',
    ])
  })
})

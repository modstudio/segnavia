import js from '@eslint/js'
import type { Linter } from 'eslint'
import jest from 'eslint-plugin-jest'
import sonarjs from 'eslint-plugin-sonarjs'
import tseslint from 'typescript-eslint'
import { LINE_WIDTH, STRICT_SOURCE_ROOTS, type StrictSourceRoot } from './architecture.ts'
import { STRICT_LINT_IGNORES, strictSourceFileGlobs } from './scripts/checks/strict-files.ts'
import { SUPPRESSION_TERMS } from './scripts/checks/suppressions.ts'

const checkedConfigs = [...tseslint.configs.strictTypeChecked, ...tseslint.configs.stylisticTypeChecked]

const typeAwareRules = {
  ...Object.assign({}, ...checkedConfigs.map((config) => config.rules ?? {})),
  '@typescript-eslint/no-empty-function': 'off',
  '@typescript-eslint/require-await': 'off',
  '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
  '@typescript-eslint/consistent-type-imports': 'error',
  // ESLint's package projects do not inherit the strict probe's noPropertyAccessFromIndexSignature flag.
  '@typescript-eslint/dot-notation': ['error', { allowIndexSignaturePropertyAccess: true }],
  '@typescript-eslint/explicit-module-boundary-types': 'error',
  '@typescript-eslint/naming-convention': [
    'error',
    { selector: 'import', format: ['camelCase', 'PascalCase'] },
    { selector: 'typeLike', format: ['PascalCase'] },
    { selector: 'function', format: ['camelCase', 'PascalCase'] },
    { selector: 'parameter', format: ['camelCase', 'PascalCase'], leadingUnderscore: 'allow' },
    { selector: 'variable', format: ['camelCase', 'PascalCase'] },
    { selector: 'variable', modifiers: ['const', 'global'], format: ['camelCase', 'UPPER_CASE', 'PascalCase'] },
  ],
  '@typescript-eslint/switch-exhaustiveness-check': [
    'error',
    { allowDefaultCaseForExhaustiveSwitch: false, requireDefaultForNonUnion: true },
  ],
  '@typescript-eslint/no-empty-object-type': ['error', { allowInterfaces: 'with-single-extends' }],
  '@typescript-eslint/no-namespace': ['error', { allowDeclarations: true }],
}

const typeScriptCaps = {
  'max-depth': ['error', 3],
  'max-len': ['error', { code: LINE_WIDTH, ignoreComments: false, ignoreUrls: true }],
  'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
  'max-lines-per-function': ['error', { max: 50, skipBlankLines: true, skipComments: true }],
  'max-params': ['error', 4],
  'no-unused-vars': 'off',
  'no-warning-comments': ['error', { terms: SUPPRESSION_TERMS, location: 'anywhere' }],
  'sonarjs/cognitive-complexity': ['error', 15],
}

const typeScriptTestRules = {
  'max-lines-per-function': 'off',
  'jest/expect-expect': 'error',
  'jest/max-nested-describe': ['error', { max: 1 }],
  'jest/no-conditional-expect': 'error',
  'jest/no-conditional-in-test': 'error',
  'jest/no-disabled-tests': 'error',
  'jest/no-focused-tests': 'error',
  'jest/no-identical-title': 'error',
  'jest/no-restricted-matchers': [
    'error',
    {
      toBeDefined: 'Assert the exact value.',
      toBeFalsy: 'Assert the exact value.',
      toBeInstanceOf: 'Assert observable state.',
      toBeTruthy: 'Assert the exact value.',
      toMatchInlineSnapshot: 'Assert explicit values.',
      toMatchSnapshot: 'Assert explicit values.',
    },
  ],
  'jest/no-standalone-expect': 'error',
  'jest/prefer-called-with': 'error',
  'jest/valid-expect': 'error',
  'no-restricted-imports': [
    'error',
    {
      paths: [
        {
          name: 'bun:test',
          importNames: ['mock', 'spyOn', 'jest'],
          message: 'Pass a fake through a port.',
        },
      ],
    },
  ],
}

const globs = (roots: readonly StrictSourceRoot[], suffix: string) => roots.map((root) => `${root}/${suffix}`)

export function strictEslintConfig(strictRoots: readonly StrictSourceRoot[]) {
  const ignores = { ignores: STRICT_LINT_IGNORES }
  if (strictRoots.length === 0) return [ignores]
  const sourceFiles = strictSourceFileGlobs(strictRoots)
  const testFiles = globs(strictRoots, '**/*.test.{ts,tsx}')
  const tsxFiles = globs(strictRoots, '**/*.tsx')
  return [
    ignores,
    {
      files: sourceFiles,
      linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' as const },
      plugins: { '@typescript-eslint': tseslint.plugin, sonarjs },
      languageOptions: {
        ecmaVersion: 2024,
        sourceType: 'module' as const,
        parser: tseslint.parser,
        parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
      },
      rules: { ...js.configs.recommended.rules, ...typeAwareRules, ...typeScriptCaps },
    },
    {
      files: tsxFiles,
      rules: { 'max-lines-per-function': ['error', { max: 80, skipBlankLines: true, skipComments: true }] },
    },
    {
      files: testFiles,
      plugins: { jest },
      settings: { jest: { globalPackage: 'bun:test' } },
      rules: typeScriptTestRules,
    },
  ] as Linter.Config[]
}

export default strictEslintConfig(STRICT_SOURCE_ROOTS)

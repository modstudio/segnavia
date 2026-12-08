import type { Finding } from './rules.ts'

export function checkStrictTypeScriptManifest(strictRoots: readonly string[], include: readonly string[]): Finding[] {
  const expected = [...strictRoots].sort()
  const actual = [...include].sort()
  return expected.length === actual.length && expected.every((root, index) => root === actual[index])
    ? []
    : [
        {
          rule: 'architecture',
          path: 'tsconfig.strict.json',
          message: `include must equal architecture.ts STRICT_SOURCE_ROOTS (expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}).`,
        },
      ]
}

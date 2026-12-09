import type { Finding } from './rules.ts'

export function checkStrictTypeScriptManifest(
  strictRoots: readonly string[],
  include: readonly string[],
  biomeIncludes: readonly string[] | undefined,
): Finding[] {
  const expected = [...strictRoots].sort()
  const actual = [...include].sort()
  const findings: Finding[] = []
  if (expected.length !== actual.length || !expected.every((root, index) => root === actual[index])) {
    findings.push({
      rule: 'architecture',
      path: 'tsconfig.strict.json',
      message: `include must equal architecture.ts STRICT_SOURCE_ROOTS (expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}).`,
    })
  }
  const expectedBiomeIncludes = expected.map((root) => `${root}/**`).sort()
  const actualBiomeIncludes = biomeIncludes === undefined ? undefined : [...biomeIncludes].sort()
  if (
    actualBiomeIncludes === undefined ||
    expectedBiomeIncludes.length !== actualBiomeIncludes.length ||
    !expectedBiomeIncludes.every((root, index) => root === actualBiomeIncludes[index])
  ) {
    findings.push({
      rule: 'architecture',
      path: 'biome.json',
      message: `the 140-column override includes must equal architecture.ts STRICT_SOURCE_ROOTS globs (expected ${JSON.stringify(expectedBiomeIncludes)}, received ${JSON.stringify(actualBiomeIncludes)}).`,
    })
  }
  return findings
}

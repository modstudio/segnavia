import type { Finding } from './rules.ts'

export function checkStrictTypeScriptManifest(
  strictRoots: readonly string[],
  include: readonly string[],
  biomeLineWidth: number | undefined,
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
  if (biomeLineWidth !== 140) {
    findings.push({
      rule: 'architecture',
      path: 'biome.json',
      message: `the repository-wide formatter line width must be 140 (received ${JSON.stringify(biomeLineWidth)}).`,
    })
  }
  return findings
}

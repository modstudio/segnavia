import { LINE_WIDTH } from '../../architecture.ts'
import type { Finding } from './rules.ts'

interface BiomeConfig {
  formatter?: { lineWidth?: number }
  overrides?: { includes?: string[]; formatter?: { lineWidth?: number } }[]
}

export function checkStrictTypeScriptManifest(
  strictRoots: readonly string[],
  include: readonly string[],
  biomeConfig: BiomeConfig,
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
  const biomeLineWidth = biomeConfig.formatter?.lineWidth
  if (biomeLineWidth !== LINE_WIDTH) {
    findings.push({
      rule: 'architecture',
      path: 'biome.json',
      message: `the repository-wide formatter line width must be ${LINE_WIDTH} (received ${JSON.stringify(biomeLineWidth)}).`,
    })
  }
  for (const override of biomeConfig.overrides ?? []) {
    if (override.formatter?.lineWidth !== undefined) {
      findings.push({
        rule: 'architecture',
        path: 'biome.json',
        message: `formatter overrides may not set lineWidth (override includes ${JSON.stringify(override.includes)}).`,
      })
    }
  }
  return findings
}

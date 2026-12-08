import { expect, test } from 'bun:test'
import { checkStrictTypeScriptManifest } from './strict-manifest.ts'

test('the strict tsconfig include list must equal the manifest strict set', () => {
  expect(checkStrictTypeScriptManifest([], [])).toEqual([])
  expect(checkStrictTypeScriptManifest(['packages/format'], [])).toEqual([
    {
      rule: 'architecture',
      path: 'tsconfig.strict.json',
      message: 'include must equal architecture.ts STRICT_SOURCE_ROOTS (expected ["packages/format"], received []).',
    },
  ])
})

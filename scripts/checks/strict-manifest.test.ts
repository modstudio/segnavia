import { expect, test } from 'bun:test'
import { checkStrictTypeScriptManifest } from './strict-manifest.ts'

test('the strict tsconfig include list must equal the manifest strict set', () => {
  expect(checkStrictTypeScriptManifest([], [], { formatter: { lineWidth: 140 } })).toEqual([])
  expect(checkStrictTypeScriptManifest(['packages/format'], [], { formatter: { lineWidth: 140 } })).toEqual([
    {
      rule: 'architecture',
      path: 'tsconfig.strict.json',
      message: 'include must equal architecture.ts STRICT_SOURCE_ROOTS (expected ["packages/format"], received []).',
    },
  ])
})

test('the Biome formatter uses 140 columns repository-wide', () => {
  expect(checkStrictTypeScriptManifest(['packages/format'], ['packages/format'], { formatter: { lineWidth: 160 } })).toEqual([
    {
      rule: 'architecture',
      path: 'biome.json',
      message: 'the repository-wide formatter line width must be 140 (received 160).',
    },
  ])
  expect(checkStrictTypeScriptManifest([], [], {})).toEqual([
    {
      rule: 'architecture',
      path: 'biome.json',
      message: 'the repository-wide formatter line width must be 140 (received undefined).',
    },
  ])
})

test('Biome formatter overrides may not set a line width', () => {
  expect(
    checkStrictTypeScriptManifest([], [], {
      formatter: { lineWidth: 140 },
      overrides: [{ includes: ['packages/format/**'], formatter: { lineWidth: 120 } }],
    }),
  ).toEqual([
    {
      rule: 'architecture',
      path: 'biome.json',
      message: 'formatter overrides may not set lineWidth (override includes ["packages/format/**"]).',
    },
  ])
})

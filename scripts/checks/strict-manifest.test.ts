import { expect, test } from 'bun:test'
import { checkStrictTypeScriptManifest } from './strict-manifest.ts'

test('the strict tsconfig include list must equal the manifest strict set', () => {
  expect(checkStrictTypeScriptManifest([], [], [])).toEqual([])
  expect(checkStrictTypeScriptManifest(['packages/format'], [], ['packages/format/**'])).toEqual([
    {
      rule: 'architecture',
      path: 'tsconfig.strict.json',
      message: 'include must equal architecture.ts STRICT_SOURCE_ROOTS (expected ["packages/format"], received []).',
    },
  ])
})

test('the Biome 140-column override include list must equal the strict manifest globs', () => {
  expect(checkStrictTypeScriptManifest(['packages/format'], ['packages/format'], ['packages/frame/**'])).toEqual([
    {
      rule: 'architecture',
      path: 'biome.json',
      message:
        'the 140-column override includes must equal architecture.ts STRICT_SOURCE_ROOTS globs (expected ["packages/format/**"], received ["packages/frame/**"]).',
    },
  ])
  expect(checkStrictTypeScriptManifest([], [], undefined)).toEqual([
    {
      rule: 'architecture',
      path: 'biome.json',
      message: 'the 140-column override includes must equal architecture.ts STRICT_SOURCE_ROOTS globs (expected [], received undefined).',
    },
  ])
})

test('a root that prefixes another agrees with the Biome override in either order', () => {
  const roots = ['packages/html', 'packages/html-editor']
  expect(checkStrictTypeScriptManifest(roots, roots, ['packages/html/**', 'packages/html-editor/**'])).toEqual([])
  expect(checkStrictTypeScriptManifest(roots, roots, ['packages/html-editor/**', 'packages/html/**'])).toEqual([])
})

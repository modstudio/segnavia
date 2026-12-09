import { describe, expect, test } from 'bun:test'
import {
  dependencyOrder,
  githubReleaseActions,
  packedPackageRefusal,
  publishedPackageRefusal,
  registryState,
  releaseDecision,
} from './publish-policy.ts'

const workspaceNames = new Set(['@segnavia/format', '@segnavia/frame'])

describe('dependencyOrder', () => {
  test('places every workspace dependency before its consumer', () => {
    const packages = [
      { name: '@segnavia/capture', dependencies: ['@segnavia/render', '@segnavia/format'] },
      { name: '@segnavia/format', dependencies: [] },
      { name: '@segnavia/render', dependencies: ['@segnavia/frame', '@segnavia/format'] },
      { name: '@segnavia/frame', dependencies: ['@segnavia/format'] },
    ]
    expect(dependencyOrder(packages)).toEqual(['@segnavia/format', '@segnavia/frame', '@segnavia/render', '@segnavia/capture'])
  })

  test('refuses a dependency cycle', () => {
    expect(() =>
      dependencyOrder([
        { name: 'one', dependencies: ['two'] },
        { name: 'two', dependencies: ['one'] },
      ]),
    ).toThrow('Could not establish package dependency order')
  })
})

describe('packedPackageRefusal', () => {
  test('refuses workspace ranges in any dependency kind', () => {
    expect(
      packedPackageRefusal(
        { name: '@segnavia/frame', version: '0.1.0', peerDependencies: { '@segnavia/format': 'workspace:*' } },
        '0.1.0',
        true,
        workspaceNames,
      ),
    ).toContain('still contains workspace:')
  })

  test('refuses a packed workspace dependency left at a stale version', () => {
    expect(
      packedPackageRefusal(
        { name: '@segnavia/frame', version: '0.1.1', dependencies: { '@segnavia/format': '0.1.0' } },
        '0.1.1',
        true,
        workspaceNames,
      ),
    ).toBe(
      '@segnavia/frame@0.1.1 depends on workspace package @segnavia/format at 0.1.0 instead of 0.1.1. Run bun run version, or bun install, to refresh bun.lock.',
    )
  })

  test('accepts an internal peer range that includes the shared version', () => {
    expect(
      packedPackageRefusal(
        { name: '@segnavia/frame', version: '0.42.0', peerDependencies: { '@segnavia/format': '>=0.41.0 <1.0.0' } },
        '0.42.0',
        true,
        workspaceNames,
      ),
    ).toBeUndefined()
  })

  test('refuses an internal peer range that excludes the shared version', () => {
    expect(
      packedPackageRefusal(
        { name: '@segnavia/frame', version: '0.42.0', peerDependencies: { '@segnavia/format': '>=0.43.0 <1.0.0' } },
        '0.42.0',
        true,
        workspaceNames,
      ),
    ).toBe('@segnavia/frame@0.42.0 has internal peer @segnavia/format at >=0.43.0 <1.0.0, which does not include shared version 0.42.0.')
  })

  test('refuses a version different from the other packages', () => {
    expect(packedPackageRefusal({ name: '@segnavia/frame', version: '0.2.0' }, '0.1.0', true, workspaceNames)).toContain(
      'does not match 0.1.0',
    )
  })

  test('refuses a tarball without the license', () => {
    expect(packedPackageRefusal({ name: '@segnavia/frame', version: '0.1.0' }, '0.1.0', false, workspaceNames)).toContain(
      'does not contain LICENSE',
    )
  })
})

describe('registry and release decisions', () => {
  test('distinguishes a missing version from a registry failure', () => {
    expect(registryState(0, '', '')).toBe('missing')
    expect(registryState(1, '', 'npm error code E404')).toBe('missing')
    expect(() => registryState(1, '', 'npm error code EAI_AGAIN')).toThrow('Could not reach the npm registry')
  })

  test('holds a private manifest missing from the registry', () => {
    expect(releaseDecision('missing', true)).toBe('hold')
  })

  test('holds a private manifest present on the registry', () => {
    expect(releaseDecision('published', true)).toBe('hold')
  })

  test('publishes or skips a public manifest according to registry state', () => {
    expect(releaseDecision('missing', false)).toBe('publish')
    expect(releaseDecision('published', false)).toBe('skip')
  })

  test('refuses to skip a published version with different contents', () => {
    expect(publishedPackageRefusal('@segnavia/frame', '0.1.0', 'sha512-local', 'sha512-registry')).toBe(
      '@segnavia/frame@0.1.0 has local integrity sha512-local but npm has sha512-registry. Release a new version.',
    )
    expect(publishedPackageRefusal('@segnavia/frame', '0.1.0', 'sha512-same', 'sha512-same')).toBeUndefined()
  })
})

describe('githubReleaseActions', () => {
  const facts = { version: '1.2.3', releasedCommit: 'released123', releaseExists: false }

  test('creates a missing tag and release', () => {
    expect(githubReleaseActions({ ...facts, tagCommit: null })).toEqual({ tag: 'create', release: 'create' })
  })

  test('keeps a tag at the released commit and edits an existing release', () => {
    expect(githubReleaseActions({ ...facts, tagCommit: 'released123', releaseExists: true })).toEqual({ tag: 'keep', release: 'edit' })
  })

  test('refuses to move a tag at another commit', () => {
    expect(githubReleaseActions({ ...facts, tagCommit: 'published456' })).toEqual({
      tag: 'refuse',
      release: 'create',
      refusal:
        'Tag v1.2.3 points to published456, not the released commit released123. Check out published456 to release the commit already tagged, or delete v1.2.3 if it is incorrect, then release again.',
    })
  })
})

import { afterEach, describe, expect, it } from 'bun:test'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cleanGitEnv } from './review-artifact.ts'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const HOOK = join(ROOT, '.githooks/pre-push')
const temporaryRepositories: string[] = []

function git(repository: string, ...arguments_: string[]): string {
  return execFileSync('git', ['-C', repository, ...arguments_], {
    encoding: 'utf8',
    env: cleanGitEnv(),
  }).trim()
}

function commit(repository: string, path: string, content: string, subject: string): string {
  const fullPath = join(repository, path)
  mkdirSync(dirname(fullPath), { recursive: true })
  writeFileSync(fullPath, content)
  git(repository, 'add', '-A')
  git(repository, 'commit', '-qm', subject)
  return git(repository, 'rev-parse', 'HEAD')
}

function makeRepository(): { repository: string; base: string } {
  const repository = mkdtempSync(join(tmpdir(), 'segnavia-pre-push-'))
  temporaryRepositories.push(repository)
  git(repository, 'init', '-q', '-b', 'main')
  git(repository, 'config', 'user.email', 'test@example.com')
  git(repository, 'config', 'user.name', 'Test')
  writeFileSync(join(repository, 'package.json'), `${JSON.stringify({ scripts: { check: 'true' } })}\n`)
  const base = commit(repository, 'README.md', 'seed\n', 'seed')
  git(repository, 'switch', '-qc', 'feature/SEGNA-130')
  return { repository, base }
}

function recordReview(repository: string, tier: number): void {
  const directory = join(repository, '.review-logs')
  mkdirSync(directory)
  writeFileSync(
    join(directory, 'feature-SEGNA-130-round-1.json'),
    `${JSON.stringify(
      {
        tier,
        reviewedSha: git(repository, 'rev-parse', 'HEAD'),
        reviewedTree: git(repository, 'rev-parse', 'HEAD^{tree}'),
      },
      null,
      2,
    )}\n`,
  )
}

function push(repository: string, base: string, localRef = 'refs/heads/feature/SEGNA-130'): { status: number; output: string } {
  const head = git(repository, 'rev-parse', 'HEAD')
  const result = spawnSync('sh', [HOOK], {
    cwd: repository,
    encoding: 'utf8',
    env: cleanGitEnv(),
    input: `${localRef} ${head} refs/heads/feature/SEGNA-130 ${base}\n`,
  })
  return { status: result.status ?? -1, output: `${result.stdout}${result.stderr}` }
}

afterEach(() => {
  for (const repository of temporaryRepositories.splice(0)) rmSync(repository, { recursive: true, force: true })
})

describe('pre-push review gate', () => {
  it('accepts a pushed tree covered by the recorded review', () => {
    const { repository, base } = makeRepository()
    commit(repository, 'ordinary.txt', 'reviewed\n', 'reviewed work')
    recordReview(repository, 1)

    expect(push(repository, base).status).toBe(0)
  })

  it('refuses and names a commit made after the review', () => {
    const { repository, base } = makeRepository()
    commit(repository, 'ordinary.txt', 'reviewed\n', 'reviewed work')
    recordReview(repository, 1)
    commit(repository, 'later.txt', 'unreviewed\n', 'unreviewed addition')

    const result = push(repository, base)
    expect(result.status).toBe(1)
    expect(result.output).toContain('Commits nobody reviewed')
    expect(result.output).toContain('unreviewed addition')
  })

  it('refuses a covered risk-surface diff reviewed at tier 1', () => {
    const { repository, base } = makeRepository()
    commit(repository, 'packages/frame/src/bridge-extra.ts', 'risky\n', 'bridge change')
    recordReview(repository, 1)

    const result = push(repository, base)
    expect(result.status).toBe(1)
    expect(result.output).toContain('require a recorded review tier of at least 2')
  })

  it('accepts a test-only risk-surface diff reviewed at tier 0', () => {
    const { repository, base } = makeRepository()
    commit(repository, 'packages/format/src/x.test.ts', 'test\n', 'format test')
    recordReview(repository, 0)

    expect(push(repository, base).status).toBe(0)
  })

  it('accepts a sanitizer test reviewed at tier 1', () => {
    const { repository, base } = makeRepository()
    commit(repository, 'packages/html/src/sanitize.test.ts', 'test\n', 'sanitizer test')
    recordReview(repository, 1)

    expect(push(repository, base).status).toBe(0)
  })

  it('refuses and names only the product file in a mixed risk-surface diff', () => {
    const { repository, base } = makeRepository()
    commit(repository, 'packages/format/src/x.test.ts', 'test\n', 'format test')
    commit(repository, 'packages/format/src/x.ts', 'product\n', 'format product')
    recordReview(repository, 1)

    const result = push(repository, base)
    expect(result.status).toBe(1)
    expect(result.output).toContain('packages/format/src/x.ts')
    expect(result.output).not.toContain('packages/format/src/x.test.ts')
  })

  it('accepts rewritten history when the reviewed tree is unchanged', () => {
    const { repository, base } = makeRepository()
    commit(repository, 'ordinary.txt', 'reviewed\n', 'reviewed work')
    recordReview(repository, 1)
    const before = git(repository, 'rev-parse', 'HEAD')
    git(repository, 'commit', '--amend', '-qm', 'rewritten reviewed work')

    expect(git(repository, 'rev-parse', 'HEAD')).not.toBe(before)
    expect(push(repository, base).status).toBe(0)
  })

  it('diffs a rebased push from the trunk merge-base', () => {
    const { repository, base } = makeRepository()
    commit(repository, 'ordinary.txt', 'reviewed\n', 'reviewed work')
    git(repository, 'switch', '-q', 'main')
    const remote = commit(repository, 'packages/frame/src/bridge-extra.ts', 'remote\n', 'remote work')
    git(repository, 'switch', '-q', 'feature/SEGNA-130')
    recordReview(repository, 1)

    expect(push(repository, remote).status).toBe(0)
    expect(git(repository, 'merge-base', remote, 'HEAD')).toBe(base)
  })

  it('fails closed when the remote SHA cannot be resolved', () => {
    const { repository } = makeRepository()
    commit(repository, 'packages/frame/src/bridge-extra.ts', 'risky\n', 'bridge change')
    recordReview(repository, 1)

    const result = push(repository, '1111111111111111111111111111111111111111')
    expect(result.status).toBe(1)
    expect(result.output).toContain('cannot be resolved or the diff failed')
    expect(result.output).toContain('Fetch the remote branch and retry')
  })

  it('resolves an attached branch from a HEAD push tuple', () => {
    const { repository, base } = makeRepository()
    commit(repository, 'ordinary.txt', 'reviewed\n', 'reviewed work')
    recordReview(repository, 1)

    expect(push(repository, base, 'HEAD').status).toBe(0)
  })

  it('refuses a HEAD push tuple from a detached HEAD', () => {
    const { repository, base } = makeRepository()
    commit(repository, 'ordinary.txt', 'reviewed\n', 'reviewed work')
    recordReview(repository, 1)
    git(repository, 'switch', '--detach', '-q')

    const result = push(repository, base, 'HEAD')
    expect(result.status).toBe(1)
    expect(result.output).toContain('HEAD is detached')
  })
})

import { expect, test } from 'bun:test'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { changedPaths, restorePendingSwap, withBaseSwap } from './ratchet-swap.ts'

function git(cwd: string, args: string[]): void {
  const result = Bun.spawnSync(['git', ...args], { cwd, stderr: 'pipe' })
  if (result.exitCode !== 0) throw new Error(result.stderr.toString())
}

function repository(): string {
  const cwd = mkdtempSync(path.join(tmpdir(), 'segnavia-ratchet-test-'))
  git(cwd, ['init', '-q'])
  git(cwd, ['config', 'user.email', 'test@example.invalid'])
  git(cwd, ['config', 'user.name', 'Test'])
  writeFileSync(path.join(cwd, 'source.ts'), 'base\n')
  git(cwd, ['add', 'source.ts'])
  git(cwd, ['commit', '-qm', 'base'])
  return cwd
}

test('the base swap restores staged and unstaged bytes and mtime without changing the index', async () => {
  const cwd = repository()
  const source = path.join(cwd, 'source.ts')
  writeFileSync(source, 'staged\n')
  git(cwd, ['add', 'source.ts'])
  writeFileSync(source, 'unstaged\n')
  const expectedMtime = new Date(1_700_000_000_000)
  utimesSync(source, expectedMtime, expectedMtime)
  const indexBefore = Bun.spawnSync(['git', 'diff', '--cached', '--binary'], { cwd }).stdout.toString()
  const changes = changedPaths(cwd, 'HEAD', true)
  await withBaseSwap(cwd, 'HEAD', changes, async () => {
    expect(readFileSync(source, 'utf8')).toBe('base\n')
  })
  expect(readFileSync(source, 'utf8')).toBe('unstaged\n')
  expect(statSync(source).mtimeMs).toBe(expectedMtime.getTime())
  expect(Bun.spawnSync(['git', 'diff', '--cached', '--binary'], { cwd }).stdout.toString()).toBe(indexBefore)
})

test('the next start restores a stale recovery record', () => {
  const cwd = repository()
  const source = path.join(cwd, 'source.ts')
  writeFileSync(source, 'head\n')
  const state = path.join(cwd, '.git', 'segnavia-ratchet')
  mkdirSync(path.join(state, 'backups'), { recursive: true })
  copyFileSync(source, path.join(state, 'backups', '0'))
  const metadata = statSync(source)
  writeFileSync(
    path.join(state, 'swap.json'),
    JSON.stringify({
      entries: [{ path: 'source.ts', backup: 'backups/0', existed: true, mode: metadata.mode, mtimeMs: metadata.mtimeMs }],
    }),
  )
  writeFileSync(source, 'base\n')
  expect(restorePendingSwap(cwd)).toBe(true)
  expect(readFileSync(source, 'utf8')).toBe('head\n')
})

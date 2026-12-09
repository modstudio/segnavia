import { expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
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

function staleRecord(cwd: string, swappedContent: string, pid = 2_147_483_647): string {
  const source = path.join(cwd, 'source.ts')
  const state = path.join(cwd, '.git', 'segnavia-ratchet')
  mkdirSync(path.join(state, 'backups'), { recursive: true })
  copyFileSync(source, path.join(state, 'backups', '0'))
  const metadata = statSync(source)
  writeFileSync(
    path.join(state, 'swap.json'),
    JSON.stringify({
      pid,
      entries: [
        {
          path: 'source.ts',
          backup: 'backups/0',
          existed: true,
          backupSha256: createHash('sha256').update(readFileSync(source)).digest('hex'),
          mode: metadata.mode,
          mtimeMs: metadata.mtimeMs,
          swappedSha256: createHash('sha256').update(swappedContent).digest('hex'),
        },
      ],
    }),
  )
  return state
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
  staleRecord(cwd, 'base\n')
  writeFileSync(source, 'base\n')
  expect(restorePendingSwap(cwd)).toBe(true)
  expect(readFileSync(source, 'utf8')).toBe('head\n')
})

test('a stale recovery restores a tree killed partway through the swap', () => {
  const cwd = repository()
  const source = path.join(cwd, 'source.ts')
  const second = path.join(cwd, 'second.ts')
  writeFileSync(second, 'base second\n')
  git(cwd, ['add', 'second.ts'])
  git(cwd, ['commit', '-qm', 'second base'])
  writeFileSync(source, 'head source\n')
  writeFileSync(second, 'head second\n')
  const state = path.join(cwd, '.git', 'segnavia-ratchet')
  mkdirSync(path.join(state, 'backups'), { recursive: true })
  copyFileSync(source, path.join(state, 'backups', '0'))
  copyFileSync(second, path.join(state, 'backups', '1'))
  const entry = (relative: string, backup: string, swapped: string) => ({
    path: relative,
    backup,
    existed: true,
    backupSha256: createHash('sha256')
      .update(readFileSync(path.join(cwd, relative)))
      .digest('hex'),
    swappedSha256: createHash('sha256').update(swapped).digest('hex'),
  })
  writeFileSync(
    path.join(state, 'swap.json'),
    JSON.stringify({
      pid: 2_147_483_647,
      entries: [entry('source.ts', 'backups/0', 'base\n'), entry('second.ts', 'backups/1', 'base second\n')],
    }),
  )
  writeFileSync(source, 'base\n')
  expect(restorePendingSwap(cwd)).toBe(true)
  expect(readFileSync(source, 'utf8')).toBe('head source\n')
  expect(readFileSync(second, 'utf8')).toBe('head second\n')
})

test('a stale recovery refuses to overwrite a later edit', () => {
  const cwd = repository()
  const source = path.join(cwd, 'source.ts')
  writeFileSync(source, 'head\n')
  const state = staleRecord(cwd, 'base\n')
  writeFileSync(source, 'users new edit\n')
  expect(() => restorePendingSwap(cwd)).toThrow(state)
  expect(() => restorePendingSwap(cwd)).toThrow('swapped paths differ: source.ts')
  expect(() => restorePendingSwap(cwd)).toThrow("copy 'backups/0' to 'source.ts', then delete the directory")
  expect(readFileSync(source, 'utf8')).toBe('users new edit\n')
})

test('a live recovery owner is refused', () => {
  const cwd = repository()
  const source = path.join(cwd, 'source.ts')
  writeFileSync(source, 'head\n')
  staleRecord(cwd, 'base\n', process.pid)
  writeFileSync(source, 'base\n')
  expect(() => restorePendingSwap(cwd)).toThrow(`live process ${String(process.pid)}`)
  expect(() => restorePendingSwap(cwd)).toThrow('wait for it to finish')
  expect(readFileSync(source, 'utf8')).toBe('base\n')
})

test('changed paths and the base swap cover added, deleted, modified and renamed files', async () => {
  const cwd = repository()
  writeFileSync(path.join(cwd, 'deleted.ts'), 'deleted base\n')
  writeFileSync(path.join(cwd, 'old.ts'), 'renamed base\n')
  git(cwd, ['add', 'deleted.ts', 'old.ts'])
  git(cwd, ['commit', '-qm', 'more base files'])
  writeFileSync(path.join(cwd, 'source.ts'), 'modified head\n')
  rmSync(path.join(cwd, 'deleted.ts'))
  writeFileSync(path.join(cwd, 'added.ts'), 'added head\n')
  writeFileSync(path.join(cwd, 'new.ts'), readFileSync(path.join(cwd, 'old.ts')))
  rmSync(path.join(cwd, 'old.ts'))
  git(cwd, ['add', '-A'])
  const expectedMtime = new Date(1_700_000_000_000)
  for (const relative of ['source.ts', 'added.ts', 'new.ts']) utimesSync(path.join(cwd, relative), expectedMtime, expectedMtime)
  const changes = changedPaths(cwd, 'HEAD', true)
  expect(changes).toEqual([
    { status: 'added', headPath: 'added.ts' },
    { status: 'deleted', basePath: 'deleted.ts' },
    { status: 'renamed', basePath: 'old.ts', headPath: 'new.ts' },
    { status: 'modified', basePath: 'source.ts', headPath: 'source.ts' },
  ])
  await withBaseSwap(cwd, 'HEAD', changes, async () => {
    expect(existsSync(path.join(cwd, 'added.ts'))).toBe(false)
    expect(readFileSync(path.join(cwd, 'deleted.ts'), 'utf8')).toBe('deleted base\n')
    expect(readFileSync(path.join(cwd, 'old.ts'), 'utf8')).toBe('renamed base\n')
    expect(existsSync(path.join(cwd, 'new.ts'))).toBe(false)
    expect(readFileSync(path.join(cwd, 'source.ts'), 'utf8')).toBe('base\n')
  })
  expect(readFileSync(path.join(cwd, 'added.ts'), 'utf8')).toBe('added head\n')
  expect(existsSync(path.join(cwd, 'deleted.ts'))).toBe(false)
  expect(existsSync(path.join(cwd, 'old.ts'))).toBe(false)
  expect(readFileSync(path.join(cwd, 'new.ts'), 'utf8')).toBe('renamed base\n')
  for (const relative of ['source.ts', 'added.ts', 'new.ts'])
    expect(statSync(path.join(cwd, relative)).mtimeMs).toBe(expectedMtime.getTime())
})

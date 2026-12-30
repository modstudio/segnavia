import { expect, test } from 'bun:test'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { StrictFinding } from './ratchet.ts'
import { checkStrictRatchet } from './strict-ratchet.ts'

function repository(): string {
  const cwd = mkdtempSync(path.join(tmpdir(), 'segnavia-strict-ratchet-test-'))
  for (const args of [
    ['init', '-q'],
    ['config', 'user.email', 'test@example.invalid'],
    ['config', 'user.name', 'Test'],
  ]) {
    const result = Bun.spawnSync(['git', ...args], { cwd, stderr: 'pipe' })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString())
  }
  writeFileSync(path.join(cwd, 'source.ts'), 'base\n')
  const commit = Bun.spawnSync(['git', 'add', 'source.ts'], { cwd })
  if (commit.exitCode !== 0) throw new Error('Could not stage fixture.')
  const result = Bun.spawnSync(['git', 'commit', '-qm', 'base'], { cwd, stderr: 'pipe' })
  if (result.exitCode !== 0) throw new Error(result.stderr.toString())
  return cwd
}

test('a collector crash refuses the ratchet and names the error', async () => {
  const cwd = repository()
  writeFileSync(path.join(cwd, 'source.ts'), 'head\n')
  const errors: unknown[][] = []
  const originalError = console.error
  console.error = (...args: unknown[]) => {
    errors.push(args)
  }
  try {
    const result = await checkStrictRatchet(cwd, true, async () => {
      throw new Error('collector exploded')
    })
    expect(result).toBe(false)
    expect(errors.flat().join('\n')).toContain('could not compare strict findings: collector exploded')
  } finally {
    console.error = originalError
  }
})

function git(cwd: string, args: string[]): void {
  const result = Bun.spawnSync(['git', ...args], { cwd, stderr: 'pipe' })
  if (result.exitCode !== 0) throw new Error(result.stderr.toString())
}

// Stands in for the linters: one finding for each `any` in the tree as it is when called.
async function findAny(cwd: string): Promise<StrictFinding[]> {
  return ['old name.ts', 'new name.ts'].flatMap((file) => {
    if (!existsSync(path.join(cwd, file))) return []
    return readFileSync(path.join(cwd, file), 'utf8')
      .split('\n')
      .flatMap((text, index) => (text.includes('any') ? [{ path: file, line: index + 1, rule: 'no-any', message: 'any' }] : []))
  })
}

async function renamed(content: string): Promise<{ passed: boolean; output: string }> {
  const cwd = repository()
  // The user settings that would change the patch format.
  git(cwd, ['config', 'diff.noprefix', 'true'])
  git(cwd, ['config', 'diff.interHunkContext', '5'])
  writeFileSync(path.join(cwd, 'old name.ts'), 'const a: any = 1\nconst b = 2\nconst c = 3\nconst d = 4\nconst e = 5\n')
  git(cwd, ['add', '-A'])
  git(cwd, ['commit', '-qm', 'finding'])
  git(cwd, ['mv', 'old name.ts', 'new name.ts'])
  writeFileSync(path.join(cwd, 'new name.ts'), content)
  git(cwd, ['add', '-A'])
  const output: unknown[] = []
  const { log, error } = console
  console.log = console.error = (...args: unknown[]) => {
    output.push(...args)
  }
  try {
    const passed = await checkStrictRatchet(cwd, true, findAny)
    return { passed, output: output.join('\n') }
  } finally {
    console.log = log
    console.error = error
  }
}

test('an unchanged line in a renamed file is neither refused nor advised', async () => {
  const result = await renamed('const a: any = 1\nconst b = 2\nconst c = 3\nconst d = 4\nconst e = 6\n')
  expect(result.passed).toBe(true)
  expect(result.output).not.toContain('advisory')
})

test('an existing finding on a modified line is advised and does not fail the check', async () => {
  const result = await renamed('const a: any = 9\nconst b = 2\nconst c = 3\nconst d = 4\nconst e = 5\n')
  expect(result.passed).toBe(true)
  expect(result.output).toContain('advisory (does not block)')
  expect(result.output).toContain('new name.ts:1: no-any')
})

test('a finding on an added line of a renamed file fails the check', async () => {
  const result = await renamed('const b = 2\nconst c = 3\nconst d = 4\nconst e = 5\nconst f: any = 6\n')
  expect(result.passed).toBe(false)
  expect(result.output).toContain('new name.ts:5: no-any')
})

test('a branch check refuses a finding on a line added since the merge base', async () => {
  const cwd = repository()
  writeFileSync(path.join(cwd, 'new name.ts'), 'const a: any = 1\nconst b = 2\n')
  git(cwd, ['add', '-A'])
  git(cwd, ['commit', '-qm', 'finding'])
  git(cwd, ['update-ref', 'refs/remotes/origin/main', 'HEAD'])
  // The old finding leaves and an identical rule returns on an inserted line, committed on the branch.
  writeFileSync(path.join(cwd, 'new name.ts'), 'const a = 1\nconst b = 2\nconst c: any = 3\n')
  git(cwd, ['commit', '-qam', 'branch'])
  writeFileSync(path.join(cwd, 'new name.ts'), 'const a = 1\nconst b = 2\nconst c: any = 3\nconst d = 4\n')
  const { error } = console
  const output: unknown[] = []
  console.error = (...args: unknown[]) => {
    output.push(...args)
  }
  try {
    expect(await checkStrictRatchet(cwd, false, findAny)).toBe(false)
    expect(output.join('\n')).toContain('new name.ts:3: no-any')
  } finally {
    console.error = error
  }
})

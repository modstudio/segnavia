import { expect, test } from 'bun:test'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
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

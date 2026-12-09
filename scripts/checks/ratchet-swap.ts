// Automatic recovery requires this module at the run's base; swap.json and its backups also permit an exact manual restore.
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import path from 'node:path'

export interface ChangedPath {
  basePath?: string
  headPath?: string
  status: 'added' | 'deleted' | 'modified' | 'renamed'
}

interface BackupEntry {
  backup: string
  existed: boolean
  mode?: number
  mtimeMs?: number
  path: string
}

interface RecoveryRecord {
  entries: BackupEntry[]
}

function isBackupEntry(value: unknown): value is BackupEntry {
  return (
    value !== null &&
    typeof value === 'object' &&
    'path' in value &&
    typeof value.path === 'string' &&
    'backup' in value &&
    typeof value.backup === 'string' &&
    'existed' in value &&
    typeof value.existed === 'boolean' &&
    (!('mode' in value) || typeof value.mode === 'number') &&
    (!('mtimeMs' in value) || typeof value.mtimeMs === 'number')
  )
}

function isRecoveryRecord(value: unknown): value is RecoveryRecord {
  return (
    value !== null && typeof value === 'object' && 'entries' in value && Array.isArray(value.entries) && value.entries.every(isBackupEntry)
  )
}

function git(cwd: string, args: string[]): Uint8Array {
  const result = Bun.spawnSync(['git', ...args], { cwd, stderr: 'pipe' })
  if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim() || `git ${args.join(' ')} failed.`)
  return result.stdout
}

function safePath(relative: string): string {
  if (relative === '' || path.isAbsolute(relative) || relative.split('/').includes('..')) {
    throw new Error(`Refusing unsafe ratchet path '${relative}'.`)
  }
  return relative
}

export function changedPaths(cwd: string, base: string, staged: boolean): ChangedPath[] {
  const args = ['diff', '-M', '--name-status', '--diff-filter=ACMRD']
  if (staged) args.push('--cached')
  args.push(base)
  return git(cwd, args)
    .toString()
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [rawStatus, first, second] = line.split('\t')
      if (rawStatus === undefined || first === undefined) throw new Error(`Could not parse git change '${line}'.`)
      const status = rawStatus[0]
      if (status === 'A') return { status: 'added', headPath: safePath(first) }
      if (status === 'D') return { status: 'deleted', basePath: safePath(first) }
      if (status === 'M') return { status: 'modified', basePath: safePath(first), headPath: safePath(first) }
      if (status === 'R' && second !== undefined) {
        return { status: 'renamed', basePath: safePath(first), headPath: safePath(second) }
      }
      throw new Error(`Could not parse git change '${line}'.`)
    })
}

function gitDirectory(cwd: string): string {
  return path.resolve(cwd, git(cwd, ['rev-parse', '--git-dir']).toString().trim())
}

function statePaths(cwd: string): { directory: string; record: string } {
  const directory = path.join(gitDirectory(cwd), 'segnavia-ratchet')
  return { directory, record: path.join(directory, 'swap.json') }
}

function readRecord(record: string): RecoveryRecord {
  const parsed: unknown = JSON.parse(readFileSync(record, 'utf8'))
  if (!isRecoveryRecord(parsed)) throw new Error(`Could not read ratchet recovery record '${record}'.`)
  return {
    entries: parsed.entries.map((entry) => ({ ...entry, path: safePath(entry.path), backup: safePath(entry.backup) })),
  }
}

export function restorePendingSwap(cwd: string): boolean {
  const state = statePaths(cwd)
  if (!existsSync(state.record)) return false
  const record = readRecord(state.record)
  for (const entry of record.entries) {
    const target = path.join(cwd, entry.path)
    if (!entry.existed) {
      rmSync(target, { force: true })
      continue
    }
    mkdirSync(path.dirname(target), { recursive: true })
    copyFileSync(path.join(state.directory, entry.backup), target)
    if (entry.mode !== undefined) chmodSync(target, entry.mode)
    if (entry.mtimeMs !== undefined) utimesSync(target, new Date(), new Date(entry.mtimeMs))
  }
  rmSync(state.directory, { recursive: true, force: true })
  return true
}

function affectedPaths(changes: readonly ChangedPath[]): string[] {
  const affected = new Set<string>()
  for (const change of changes) {
    if (change.headPath !== undefined) affected.add(change.headPath)
    if (change.basePath !== undefined) affected.add(change.basePath)
  }
  return [...affected].sort()
}

function createRecord(cwd: string, changes: readonly ChangedPath[]): RecoveryRecord {
  const state = statePaths(cwd)
  mkdirSync(path.join(state.directory, 'backups'), { recursive: true })
  const entries = affectedPaths(changes).map((relative, index): BackupEntry => {
    const source = path.join(cwd, relative)
    const backup = `backups/${String(index)}`
    if (!existsSync(source)) return { path: relative, backup, existed: false }
    const metadata = statSync(source)
    copyFileSync(source, path.join(state.directory, backup))
    return { path: relative, backup, existed: true, mode: metadata.mode, mtimeMs: metadata.mtimeMs }
  })
  const record = { entries }
  const temporary = path.join(state.directory, 'swap.pending.json')
  writeFileSync(temporary, `${JSON.stringify(record, null, 2)}\n`)
  renameSync(temporary, state.record)
  return record
}

function applyBase(cwd: string, base: string, changes: readonly ChangedPath[]): void {
  for (const change of changes) {
    if (change.headPath !== undefined && change.headPath !== change.basePath) rmSync(path.join(cwd, change.headPath), { force: true })
    if (change.basePath === undefined) continue
    const target = path.join(cwd, change.basePath)
    mkdirSync(path.dirname(target), { recursive: true })
    writeFileSync(target, git(cwd, ['show', `${base}:${change.basePath}`]))
  }
}

export async function withBaseSwap<T>(cwd: string, base: string, changes: readonly ChangedPath[], run: () => Promise<T>): Promise<T> {
  restorePendingSwap(cwd)
  if (changes.length === 0) return run()
  createRecord(cwd, changes)
  const restoreAndExit = (signal: NodeJS.Signals) => {
    restorePendingSwap(cwd)
    process.exit(signal === 'SIGINT' ? 130 : 143)
  }
  process.once('SIGINT', restoreAndExit)
  process.once('SIGTERM', restoreAndExit)
  try {
    applyBase(cwd, base, changes)
    return await run()
  } finally {
    process.off('SIGINT', restoreAndExit)
    process.off('SIGTERM', restoreAndExit)
    restorePendingSwap(cwd)
  }
}

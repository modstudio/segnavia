// Automatic recovery requires this module at the run's base; swap.json and its backups also permit an exact manual restore.
import { createHash } from 'node:crypto'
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
  backupSha256?: string
  existed: boolean
  mode?: number
  mtimeMs?: number
  path: string
  swappedSha256?: string
}

interface RecoveryRecord {
  entries: BackupEntry[]
  pid: number
}

function isBackupEntry(value: unknown): value is BackupEntry {
  return (
    value !== null &&
    typeof value === 'object' &&
    'path' in value &&
    typeof value.path === 'string' &&
    'backup' in value &&
    typeof value.backup === 'string' &&
    (!('backupSha256' in value) || (typeof value.backupSha256 === 'string' && /^[a-f\d]{64}$/u.test(value.backupSha256))) &&
    'existed' in value &&
    typeof value.existed === 'boolean' &&
    (!('mode' in value) || typeof value.mode === 'number') &&
    (!('mtimeMs' in value) || typeof value.mtimeMs === 'number') &&
    (!('swappedSha256' in value) || (typeof value.swappedSha256 === 'string' && /^[a-f\d]{64}$/u.test(value.swappedSha256)))
  )
}

function isRecoveryRecord(value: unknown): value is RecoveryRecord {
  return (
    value !== null &&
    typeof value === 'object' &&
    'entries' in value &&
    Array.isArray(value.entries) &&
    value.entries.every(isBackupEntry) &&
    'pid' in value &&
    typeof value.pid === 'number' &&
    Number.isInteger(value.pid) &&
    value.pid > 0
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

/** The zero-context patch from the base to the working tree for the changed paths. */
export function changedDiff(cwd: string, base: string, changes: readonly ChangedPath[]): string {
  const paths = affectedPaths(changes)
  if (paths.length === 0) return ''
  // Every option a user's git config could otherwise change is pinned, so the patch keeps one format.
  const format = ['--no-color', '--no-ext-diff', '--no-textconv', '--no-relative', '--src-prefix=a/', '--dst-prefix=b/']
  const hunks = ['-M', '-U0', '-w', '--inter-hunk-context=0', '--diff-algorithm=myers', '--indent-heuristic']
  const options = ['-c', 'core.quotePath=false', '--literal-pathspecs']
  return git(cwd, [...options, 'diff', ...format, ...hunks, base, '--', ...paths]).toString()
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
    pid: parsed.pid,
  }
}

function restoreRecord(cwd: string, state: ReturnType<typeof statePaths>, record: RecoveryRecord): void {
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
}

function processIsAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

function sha256(content: Uint8Array): string {
  return createHash('sha256').update(content).digest('hex')
}

function matchesSwappedState(cwd: string, entry: BackupEntry): boolean {
  const target = path.join(cwd, entry.path)
  if (entry.swappedSha256 === undefined) return !existsSync(target)
  if (!existsSync(target)) return false
  try {
    return sha256(readFileSync(target)) === entry.swappedSha256
  } catch {
    return false
  }
}

function matchesBackupState(cwd: string, entry: BackupEntry): boolean {
  const target = path.join(cwd, entry.path)
  if (!entry.existed) return !existsSync(target)
  if (entry.backupSha256 === undefined || !existsSync(target)) return false
  try {
    return sha256(readFileSync(target)) === entry.backupSha256
  } catch {
    return false
  }
}

export function restorePendingSwap(cwd: string): boolean {
  const state = statePaths(cwd)
  if (!existsSync(state.record)) return false
  const record = readRecord(state.record)
  if (processIsAlive(record.pid)) {
    throw new Error(`Ratchet swap '${state.directory}' belongs to live process ${String(record.pid)}; wait for it to finish.`)
  }
  const differing = record.entries
    .filter((entry) => !matchesSwappedState(cwd, entry) && !matchesBackupState(cwd, entry))
    .map((entry) => entry.path)
  if (differing.length > 0) {
    const restores = record.entries
      .map((entry) => (entry.existed ? `copy '${entry.backup}' to '${entry.path}'` : `delete '${entry.path}'`))
      .join(', ')
    const refusal = `Refusing stale ratchet restore from '${state.directory}': swapped paths differ: ${differing.join(', ')}.`
    throw new Error(`${refusal} Restore by hand: from that directory, ${restores}, then delete the directory.`)
  }
  restoreRecord(cwd, state, record)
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

function swappedSha256(cwd: string, base: string, relative: string, changes: readonly ChangedPath[]): string | undefined {
  const hasBase = changes.some((change) => change.basePath === relative)
  return hasBase ? sha256(git(cwd, ['show', `${base}:${relative}`])) : undefined
}

function createRecord(cwd: string, base: string, changes: readonly ChangedPath[]): RecoveryRecord {
  const state = statePaths(cwd)
  mkdirSync(state.directory, { recursive: true })
  try {
    writeFileSync(state.record, `${JSON.stringify({ entries: [], pid: process.pid }, null, 2)}\n`, { flag: 'wx' })
  } catch {
    const owner = readRecord(state.record)
    if (processIsAlive(owner.pid)) {
      throw new Error(`Ratchet swap '${state.directory}' belongs to live process ${String(owner.pid)}; wait for it to finish.`)
    }
    throw new Error(`A stale ratchet swap appeared at '${state.directory}'; run the check again to recover it.`)
  }
  mkdirSync(path.join(state.directory, 'backups'))
  const entries = affectedPaths(changes).map((relative, index): BackupEntry => {
    const source = path.join(cwd, relative)
    const backup = `backups/${String(index)}`
    const swapped = swappedSha256(cwd, base, relative, changes)
    if (!existsSync(source)) return { path: relative, backup, existed: false, ...(swapped === undefined ? {} : { swappedSha256: swapped }) }
    const metadata = statSync(source)
    copyFileSync(source, path.join(state.directory, backup))
    return {
      path: relative,
      backup,
      existed: true,
      mode: metadata.mode,
      mtimeMs: metadata.mtimeMs,
      backupSha256: sha256(readFileSync(source)),
      ...(swapped === undefined ? {} : { swappedSha256: swapped }),
    }
  })
  const record = { entries, pid: process.pid }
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
  if (changes.length === 0) return run()
  createRecord(cwd, base, changes)
  const restoreAndExit = (signal: NodeJS.Signals) => {
    const state = statePaths(cwd)
    restoreRecord(cwd, state, readRecord(state.record))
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
    const state = statePaths(cwd)
    restoreRecord(cwd, state, readRecord(state.record))
  }
}

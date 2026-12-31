import { existsSync } from 'node:fs'
import path from 'node:path'
import type { StrictSourceRoot } from '../../architecture.ts'

const ROOT = path.resolve(import.meta.dirname, '../..')

export const STRICT_LINT_IGNORES = ['**/dist/**', '**/node_modules/**', 'out/**', 'packages/render/test-fixtures/lcms/dist/**']

export function strictSourceFileGlobs(roots: readonly StrictSourceRoot[]): string[] {
  return roots.map((root) => `${root}/**/*.{ts,tsx}`)
}

/** Selects the changed strict files to lint, without deleted ones, whose paths ESLint refuses. */
export function selectChangedStrictSourceFiles(
  files: readonly string[],
  roots: readonly StrictSourceRoot[],
  exists: (file: string) => boolean = (file) => existsSync(path.join(ROOT, file)),
): string[] {
  return files.filter((file) => {
    if (!roots.some((root) => file.startsWith(`${root}/`))) return false
    if (!/\.tsx?$/.test(file)) return false
    return !file.split('/').some((part) => part === 'dist' || part === 'node_modules') && exists(file)
  })
}

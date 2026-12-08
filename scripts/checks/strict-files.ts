import type { StrictSourceRoot } from '../../architecture.ts'

export const STRICT_LINT_IGNORES = ['**/dist/**', '**/node_modules/**', 'out/**', 'packages/render/test-fixtures/lcms/dist/**']

export function strictSourceFileGlobs(roots: readonly StrictSourceRoot[]): string[] {
  return roots.map((root) => `${root}/**/*.{ts,tsx}`)
}

export function selectChangedStrictSourceFiles(files: readonly string[], roots: readonly StrictSourceRoot[]): string[] {
  return files.filter((file) => {
    if (!roots.some((root) => file.startsWith(`${root}/`))) return false
    if (!/\.tsx?$/.test(file)) return false
    return !file.split('/').some((part) => part === 'dist' || part === 'node_modules')
  })
}

import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

export function hostNamesFile(root: string, commonDir: string, exists: (file: string) => boolean): string | undefined {
  const local = path.join(root, 'host-names.local')
  if (exists(local)) return local

  const main = path.join(path.dirname(commonDir), 'host-names.local')
  if (exists(main)) return main
  return undefined
}

export function readHostNames(root: string): string[] {
  const commonDir = Bun.spawnSync(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root })
    .stdout.toString()
    .trim()
  const file = hostNamesFile(root, commonDir, existsSync)
  if (!file) return []
  return readFileSync(file, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'))
}

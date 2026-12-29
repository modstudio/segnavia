// Builds every installable artifact.

import { copyFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { PACKAGES } from '../architecture.ts'

const ROOT = path.resolve(import.meta.dirname, '..')

async function run(command: string[]): Promise<void> {
  const process = Bun.spawn(command, { cwd: ROOT, stdout: 'inherit', stderr: 'inherit' })
  if ((await process.exited) !== 0) throw new Error(`${command.join(' ')} failed.`)
}

await run(['bunx', 'tsdown'])
const { diagramProviderScript } = await import('../packages/diagrams/src/script.ts')
writeFileSync(
  path.join(ROOT, 'packages/diagrams/dist/script.js'),
  `export const diagramProviderScript=${JSON.stringify(diagramProviderScript)};\n`,
)
// The browser bundles are self-contained, so they are built before the record
// step and carry none of the recorded sources.
await run(['bunx', 'tsdown', '--config', 'tsdown.browser.config.ts'])
// Node returns a function's source exactly as the built module spells it; Bun
// re-prints it, so these two steps run under Node.
await run(['node', 'scripts/page-functions/record.mjs'])
await run(['node', 'scripts/page-functions/guard.mjs'])
for (const name of Object.keys(PACKAGES)) copyFileSync(path.join(ROOT, 'LICENSE'), path.join(ROOT, 'packages', name, 'LICENSE'))

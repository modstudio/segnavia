import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { RenderRefusedError } from './errors.ts'

// Bun's resolver refuses a package export whose file is absent, while Node
// returns the address and the read fails, so both steps share one refusal.
export async function readPlayerBundle(): Promise<string> {
  try {
    const url = import.meta.resolve('@segnavia/frame/browser/player-bundle')
    return await readFile(fileURLToPath(url), 'utf8')
  } catch {
    throw new RenderRefusedError('The built player bundle was not found; build @segnavia/frame to clear this refusal.')
  }
}

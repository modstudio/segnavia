import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { RenderRefusedError } from './errors.ts'

export async function readPlayerBundle(): Promise<string> {
  const url = import.meta.resolve('@segnavia/frame/browser/player-bundle')
  try {
    return await readFile(fileURLToPath(url), 'utf8')
  } catch {
    throw new RenderRefusedError('The built player bundle was not found; build @segnavia/frame to clear this refusal.')
  }
}

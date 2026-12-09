import type { ProofImageOptions } from './options.ts'
import { refuseUnknownOptions } from './render-option-keys.ts'

export function parseProofImageOptions(options: ProofImageOptions): ProofImageOptions {
  refuseUnknownOptions('proofImage', options)
  return options
}

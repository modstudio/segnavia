import { parseAsOfInputs } from '@segnavia/html'
import { type ProofImageOptions, parseComposedRenderOptions } from './options.ts'
import { parsePdfOptions } from './protection-options.ts'
import { refuseUnknownOptions } from './render-option-keys.ts'
import type { DeckPdfInputOptions } from './renderer.ts'
import { parseWatermarkOption } from './watermark-options.ts'

export function parseDeckPdfOptions(options: DeckPdfInputOptions) {
  refuseUnknownOptions('deckPdf', options)
  const parsed = parseAsOfInputs(parsePdfOptions(parseComposedRenderOptions(options), 'deckPdf'))
  return parseWatermarkOption(parsed, 'deckPdf')
}

export function parseProofImageOptions(options: ProofImageOptions): ProofImageOptions {
  refuseUnknownOptions('proofImage', options)
  return options
}

// Applies the embedded-scope check to each script the book composer builds:
// line notes add their own functions to the shared scope.

import { composerScript } from '@segnavia/frame/composer'
import { checkEmbeddedScope } from './embedded-scope.ts'
import type { Finding } from './rules.ts'

const COMPOSER_CONFIGS = [
  ['composer script', '{}'],
  ['composer script with line notes', '{"lineNoteSeries":[{}]}'],
] as const

export function composerScopeFindings(): Finding[] {
  return COMPOSER_CONFIGS.flatMap(([label, config]) => checkEmbeddedScope(label, composerScript(config)))
}

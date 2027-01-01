import { type ContentValue, comparableContent } from './content-value.ts'
import type { DeckController, DeckState, ResolvedContent } from './controller.ts'
import type { PoolOptions } from './frame-pool-options.ts'

export function poolContentValue(
  content: ResolvedContent,
  scripts: NonNullable<DeckState['deck']>['scripts'],
  controller: DeckController,
  options: PoolOptions,
): ContentValue {
  const value = comparableContent(
    content,
    (path) => controller.url(path),
    scripts,
    `${options.fontCss ?? ''}${options.css}`,
    options.csp,
    options.origins,
    options.forms,
  )
  // Only a document the library builds reports links, so other content stays as it is.
  return { ...value, reportLinks: content.kind === 'html' && options.reportLinks === true }
}

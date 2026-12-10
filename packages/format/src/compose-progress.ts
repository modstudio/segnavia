export const COMPOSE_PROGRESS_PAGES_LIMIT = 10_000

export interface ComposeProgress {
  readonly pages: number
  readonly total: number
}

export function boundComposeProgress(value: unknown): ComposeProgress | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const pages = 'pages' in value ? value.pages : undefined
  const total = 'total' in value ? value.total : undefined
  if (typeof pages !== 'number' || !Number.isInteger(pages) || pages < 0 || pages > COMPOSE_PROGRESS_PAGES_LIMIT) return undefined
  if (typeof total !== 'number' || !Number.isInteger(total) || total < 0 || total > COMPOSE_PROGRESS_PAGES_LIMIT || pages > total) {
    return undefined
  }
  return { pages, total }
}

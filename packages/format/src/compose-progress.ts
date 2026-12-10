export const COMPOSE_PROGRESS_PAGES_LIMIT = 10_000

export interface ComposeProgress {
  readonly pages: number
  readonly total: number
}

export function boundComposeProgress(value: unknown): ComposeProgress | undefined {
  if (!isRecord(value)) return undefined
  const pages = value['pages']
  const total = value['total']
  if (typeof pages !== 'number' || !Number.isInteger(pages) || pages < 0 || pages > COMPOSE_PROGRESS_PAGES_LIMIT) return undefined
  if (typeof total !== 'number' || !Number.isInteger(total) || total < 0 || total > COMPOSE_PROGRESS_PAGES_LIMIT || pages > total) {
    return undefined
  }
  return { pages, total }
}

import { isRecord } from './closed-object.ts'

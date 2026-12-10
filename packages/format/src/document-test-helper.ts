import type { Document } from './document.ts'

export const BOARD_SETTING_CASES = [
  ['scripts', 'refuse'],
  ['lang', 'he'],
] as const

export function firstDocumentChildId(node: Document['children'][number] | undefined): string | undefined {
  return node !== undefined && 'children' in node && node.children !== undefined ? node.children[0]?.id : undefined
}

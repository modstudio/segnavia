import type { ServeFrame } from './frame-write.ts'

export function resetRailPreviews(root: ParentNode): void {
  for (const preview of root.querySelectorAll<HTMLElement>('.preview')) {
    preview.dataset.generation = String(Number(preview.dataset.generation ?? '0') + 1)
    preview.replaceChildren()
  }
}

export function refreshRailPreviews(root: ParentNode, previous: ServeFrame | undefined, next: ServeFrame | undefined): void {
  if (previous === next) return
  resetRailPreviews(root)
}

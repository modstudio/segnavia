import type { Frame } from 'playwright-core'

// Ink comparison sees only a window's own galley blocks: text the page adds around its windows is hidden.
export async function hideOutsideText(frame: Frame, hidden: boolean): Promise<void> {
  await frame.evaluate((hide) => {
    const nodes = document.querySelectorAll(
      '[data-segnavia-region], [data-segnavia-page-note], [data-segnavia-notes-galley], [data-segnavia-table-header]',
    )
    // Opacity also hides descendants that carry their own resolved visibility, as a repeated header copy does.
    for (const node of Array.from(nodes)) (node as HTMLElement).style.opacity = hide ? '0' : ''
  }, hidden)
}

export async function hideOtherGalleyBlocks(frame: Frame, view: { flow: string; blocks: readonly number[] }, hide: boolean): Promise<void> {
  await frame.evaluate(
    ({ flow, blocks, hide: hideBlocks }) => {
      const root = document.querySelector(`[data-segnavia-galley-source] [data-segnavia-flow="${flow}"]`)
      if (!root) return
      const kept = new Set(blocks)
      for (const [index, child] of Array.from(root.children).entries()) {
        if (child.tagName === 'STYLE' || child.tagName === 'SCRIPT') continue
        const held = child as HTMLElement
        if (!hideBlocks) {
          if (held.hasAttribute('data-segnavia-ink-hide')) held.style.visibility = ''
          held.removeAttribute('data-segnavia-ink-hide')
          continue
        }
        if (kept.has(index)) continue
        held.setAttribute('data-segnavia-ink-hide', '')
        held.style.visibility = 'hidden'
      }
    },
    { flow: view.flow, blocks: view.blocks, hide },
  )
}

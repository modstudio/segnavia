import { embedFunction } from '@segnavia/html'
import { logicalExtent, verticalWritingMode } from './composer-axis-policy.ts'
import { contentInlineSize } from './composer-paragraph-box.ts'

/** Redistribute only the space left after each narrower column takes its natural width. */
export function alignedWidths(natural: readonly number[], available: number): number[] {
  const ordered = [...natural].sort((a, b) => a - b)
  let remaining = Math.max(0, available)
  let share = 0
  for (const [index, width] of ordered.entries()) {
    share = remaining / (ordered.length - index)
    if (width >= share) break
    remaining -= width
  }
  return natural.map((width) => Math.min(width, share))
}

// Resolve relative units against the aligning block, even when its rows use different type sizes.
function alignedGap(block: HTMLElement): number {
  const probe = block.ownerDocument.createElement('span')
  probe.style.cssText = 'position:absolute;visibility:hidden;font:inherit;column-gap:var(--segnavia-piece-gap,1em)'
  block.append(probe)
  const gap = parseFloat(getComputedStyle(probe).columnGap)
  probe.remove()
  return gap
}

function prepareAlignedRow(row: HTMLElement): number {
  const pieces = row.querySelectorAll<HTMLElement>(':scope > [data-piece]')
  if (!pieces.length) return 0
  row.setAttribute('data-segnavia-aligned-line', '')
  row.style.display = 'grid'
  row.style.justifyContent = 'start'
  row.style.gridTemplateColumns = pieces.length === 1 ? 'minmax(0, 1fr)' : `repeat(${String(pieces.length)}, max-content)`
  for (const [index, piece] of Array.from(pieces).entries()) {
    piece.style.gridColumn = String(index + 1)
    piece.style.gridRow = '1'
    piece.style.minInlineSize = '0'
    piece.style.overflowWrap = 'anywhere'
  }
  return pieces.length
}

function alignBlock(block: HTMLElement): void {
  const rows = Array.from(block.querySelectorAll<HTMLElement>('[data-line]')).filter((row) => row.closest('[data-align]') === block)
  const shared = rows.filter((row) => prepareAlignedRow(row) > 1)
  if (!shared.length) return
  const gap = alignedGap(block)
  const natural: number[] = []
  let measure = Infinity
  for (const row of shared) {
    const style = getComputedStyle(row)
    const tracks = style.gridTemplateColumns.split(' ').map(parseFloat)
    for (const [index, width] of tracks.entries()) natural[index] = Math.max(natural[index] ?? 0, width)
    measure = Math.min(measure, contentInlineSize(row.getBoundingClientRect(), style))
  }
  const widths = alignedWidths(natural, measure - gap * (natural.length - 1))
  for (const row of shared) {
    const count = row.querySelectorAll(':scope > [data-piece]').length
    row.style.columnGap = `${String(gap)}px`
    row.style.gridTemplateColumns = widths
      .slice(0, count)
      .map((width) => `${String(width)}px`)
      .join(' ')
  }
}

export function alignLines(root: ParentNode | null): void {
  root?.querySelectorAll<HTMLElement>('[data-align]').forEach(alignBlock)
}

export function flowAlignmentScript(): string {
  return `${embedFunction('verticalWritingMode', verticalWritingMode)}
${embedFunction('logicalExtent', logicalExtent)}
${embedFunction('contentInlineSize', contentInlineSize)}
${alignedLinesScript()}
if(document.querySelector('[data-align]')){
  var alignFlow=function(){alignLines(document);};
  alignFlow();
  document.fonts.ready.then(alignFlow);
  window.addEventListener('resize',alignFlow);
}`
}

export function alignedLinesScript(): string {
  return [
    embedFunction('alignedWidths', alignedWidths),
    embedFunction('alignedGap', alignedGap),
    embedFunction('prepareAlignedRow', prepareAlignedRow),
    embedFunction('alignBlock', alignBlock),
    embedFunction('alignLines', alignLines),
  ].join('\n')
}

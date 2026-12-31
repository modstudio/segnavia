import { resolveDirection, TEXT_STYLE_PROPERTIES, textDirection } from '@segnavia/format'
import { embedFunction } from '@segnavia/html'
import { logicalExtent, verticalWritingMode } from './composer-axis-policy.ts'
import { contentInlineSize } from './composer-paragraph-box.ts'
import { composerFailureHandlers } from './composition-failure.ts'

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
function alignedGap(block: HTMLElement, property: string): number {
  const probe = block.ownerDocument.createElement('span')
  probe.style.cssText = 'position:absolute;visibility:hidden;font:inherit;'
  probe.style.columnGap = `var(${property})`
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
  const dir = row.getAttribute('dir')?.toLowerCase()
  const declared = dir === 'rtl' || dir === 'ltr' ? dir : undefined
  row.style.direction = resolveDirection(declared, row.lang, row.textContent)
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

function alignBlock(block: HTMLElement, property: string, displays: WeakMap<HTMLElement, string>): void {
  const rows = Array.from(block.querySelectorAll<HTMLElement>('[data-line]')).filter((row) => row.closest('[data-align]') === block)
  // Restore the authored display before testing visibility again after a resize.
  for (const row of rows) {
    const display = displays.get(row)
    if (display !== undefined && row.style.display === 'grid') row.style.display = display
  }
  const visible = rows.filter((row) => row.getClientRects().length > 0)
  const shared = visible.filter((row) => {
    displays.set(row, row.style.display)
    return prepareAlignedRow(row) > 1
  })
  if (!shared.length) return
  const gap = alignedGap(block, property)
  const natural: number[] = []
  let measure = Infinity
  for (const row of shared) {
    const style = getComputedStyle(row)
    const tracks = style.gridTemplateColumns.split(' ').map(parseFloat)
    for (const [index, width] of tracks.entries()) natural[index] = Math.max(natural[index] ?? 0, width)
    measure = Math.min(measure, contentInlineSize(row.getBoundingClientRect(), style))
  }
  const available = measure - gap * (natural.length - 1)
  if (available <= 0) {
    throw new Error(`pieceGap of ${String(gap)}px leaves no room for ${String(natural.length)} columns in a width of ${String(measure)}px`)
  }
  const widths = alignedWidths(natural, available)
  for (const row of shared) {
    const count = row.querySelectorAll(':scope > [data-piece]').length
    row.style.columnGap = `${String(gap)}px`
    row.style.gridTemplateColumns = widths
      .slice(0, count)
      .map((width) => `${String(width)}px`)
      .join(' ')
  }
}

function alignRows(root: ParentNode | null, property: string, displays: WeakMap<HTMLElement, string>): void {
  root?.querySelectorAll<HTMLElement>('[data-align]').forEach((block) => {
    alignBlock(block, property, displays)
  })
}

export function flowAlignmentScript(): string {
  return `(function(){
${composerFailureHandlers()}
${alignedLinesScript()}
if(document.querySelector('[data-align]')){
  var alignFlow=function(){try{alignLines(document);}catch(error){failScript(error);}};
  alignFlow();
  document.fonts.ready.then(alignFlow);
  window.addEventListener('resize',alignFlow);
}
})();`
}

export function alignedLinesScript(): string {
  return [
    embedFunction('verticalWritingMode', verticalWritingMode),
    embedFunction('logicalExtent', logicalExtent),
    embedFunction('contentInlineSize', contentInlineSize),
    embedFunction('textDirection', textDirection),
    embedFunction('resolveDirection', resolveDirection),
    embedFunction('alignedWidths', alignedWidths),
    embedFunction('alignedGap', alignedGap),
    embedFunction('prepareAlignedRow', prepareAlignedRow),
    embedFunction('alignBlock', alignBlock),
    embedFunction('alignRows', alignRows),
    `var alignedDisplays=new WeakMap();var alignLines=function(root){alignRows(root,${JSON.stringify(TEXT_STYLE_PROPERTIES.pieceGap.cssProperty)},alignedDisplays);};`,
  ].join('\n')
}

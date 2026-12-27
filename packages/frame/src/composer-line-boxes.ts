import type { MeasuredLineBox } from './composer-measure.ts'

export function groupedLineBoxes(groups: readonly MeasuredLineBox[], boxes: readonly MeasuredLineBox[]): MeasuredLineBox[] {
  const measured = groups.map((group) => ({ line: { ...group }, anchor: group }))
  const ordered = boxes.toSorted((left, right) => left.bottom - left.top - (right.bottom - right.top) || left.top - right.top)
  for (const box of ordered) {
    const height = box.bottom - box.top
    const candidates = measured
      .map((group) => {
        const overlap = Math.min(group.anchor.bottom, box.bottom) - Math.max(group.anchor.top, box.top)
        const anchorHeight = group.anchor.bottom - group.anchor.top
        return { group, overlap, shared: Math.min(height, anchorHeight) }
      })
      .filter((candidate) => candidate.shared > 0 && candidate.overlap >= candidate.shared / 2)
      .sort(
        (left, right) =>
          right.overlap / right.shared - left.overlap / left.shared ||
          Math.abs((left.group.anchor.top + left.group.anchor.bottom) / 2 - (box.top + box.bottom) / 2) -
            Math.abs((right.group.anchor.top + right.group.anchor.bottom) / 2 - (box.top + box.bottom) / 2) ||
          left.group.anchor.top - right.group.anchor.top,
      )
    const found = candidates[0]?.group
    if (!found) measured.push({ line: { ...box }, anchor: box })
    else {
      found.line.top = Math.min(found.line.top, box.top)
      found.line.bottom = Math.max(found.line.bottom, box.bottom)
    }
  }
  return measured.map((group) => group.line).sort((left, right) => left.top - right.top)
}

interface LineBox {
  top: number
  bottom: number
  width?: number
}

export function groupedLineBoxes(groups: readonly LineBox[], boxes: readonly LineBox[]): LineBox[] {
  const heightBucket = (box: LineBox) => Math.round((box.bottom - box.top) * 2) / 2
  const bucketWidths = new Map<number, number>()
  for (const box of boxes) {
    const height = heightBucket(box)
    bucketWidths.set(height, (bucketWidths.get(height) ?? 0) + (box.width ?? 1))
  }
  const typicalHeight = [...bucketWidths].sort((left, right) => right[1] - left[1] || right[0] - left[0])[0]?.[0]
  const typical = boxes.filter((box) => heightBucket(box) === typicalHeight)
  const measured = [...groups, ...typical].map((box) => ({ line: { top: box.top, bottom: box.bottom }, anchor: box }))
  const remaining = boxes
    .filter((box) => heightBucket(box) !== typicalHeight)
    .sort((left, right) => left.bottom - left.top - (right.bottom - right.top) || left.top - right.top || left.bottom - right.bottom)
  const unmatched: LineBox[] = []
  for (const box of remaining) {
    const candidates = measured
      .map((group) => {
        const overlap = Math.min(group.anchor.bottom, box.bottom) - Math.max(group.anchor.top, box.top)
        const centerDistance = Math.abs((group.anchor.top + group.anchor.bottom - box.top - box.bottom) / 2)
        return { group, overlap, centerDistance }
      })
      .filter((candidate) => candidate.overlap > 0)
      .sort(
        (left, right) =>
          right.overlap - left.overlap || left.centerDistance - right.centerDistance || left.group.anchor.top - right.group.anchor.top,
      )
    const tallerThanTypical = typicalHeight !== undefined && heightBucket(box) > typicalHeight
    const found = candidates.length === 1 || !tallerThanTypical ? candidates[0]?.group : undefined
    if (!found) unmatched.push({ top: box.top, bottom: box.bottom })
    else {
      found.line.top = Math.min(found.line.top, box.top)
      found.line.bottom = Math.max(found.line.bottom, box.bottom)
    }
  }
  return [...measured.map((group) => group.line), ...unmatched].sort((left, right) => left.top - right.top || left.bottom - right.bottom)
}

export interface LineBox {
  top: number
  bottom: number
  width?: number
}

interface GroupedLineBox {
  line: LineBox
  anchor: LineBox
}

export function boxHeight(box: LineBox): number {
  return box.bottom - box.top
}

export function typicalBoxHeight(boxes: readonly LineBox[]): number | undefined {
  const ordered = [...boxes].sort((left, right) => boxHeight(left) - boxHeight(right))
  const totalWidth = ordered.reduce((total, box) => total + (box.width ?? 1), 0)
  let width = 0
  for (const box of ordered) {
    width += box.width ?? 1
    if (width >= totalWidth / 2) return boxHeight(box)
  }
  return undefined
}

export function joiningCandidates(
  groups: readonly GroupedLineBox[],
  box: LineBox,
): { group: GroupedLineBox; overlap: number; shared: number }[] {
  const height = boxHeight(box)
  return groups
    .map((group) => {
      const overlap = Math.min(group.anchor.bottom, box.bottom) - Math.max(group.anchor.top, box.top)
      return { group, overlap, shared: Math.min(height, boxHeight(group.anchor)) }
    })
    .filter((candidate) => candidate.shared > 0 && candidate.overlap >= candidate.shared / 2)
    .sort(
      (left, right) =>
        right.overlap / right.shared - left.overlap / left.shared ||
        Math.abs((left.group.anchor.top + left.group.anchor.bottom - box.top - box.bottom) / 2) -
          Math.abs((right.group.anchor.top + right.group.anchor.bottom - box.top - box.bottom) / 2) ||
        left.group.anchor.top - right.group.anchor.top,
    )
}

export function attachBox(groups: GroupedLineBox[], box: LineBox, refuseMultiple: boolean): void {
  const candidates = joiningCandidates(groups, box)
  const found = candidates.length > 1 && refuseMultiple ? undefined : candidates[0]?.group
  if (!found) {
    groups.push({ line: { top: box.top, bottom: box.bottom }, anchor: box })
    return
  }
  found.line.top = Math.min(found.line.top, box.top)
  found.line.bottom = Math.max(found.line.bottom, box.bottom)
}

export function groupedLineBoxes(groups: readonly LineBox[], boxes: readonly LineBox[]): LineBox[] {
  const typicalHeight = typicalBoxHeight(boxes)
  const ordered = [...boxes].sort((left, right) => left.top - right.top || left.bottom - right.bottom)
  const typical = ordered.filter((box) => boxHeight(box) === typicalHeight)
  const smaller = ordered.filter((box) => typicalHeight !== undefined && boxHeight(box) < typicalHeight)
  const taller = ordered.filter((box) => typicalHeight !== undefined && boxHeight(box) > typicalHeight)
  const measured: GroupedLineBox[] = []
  const lineBoxes = [...groups, ...typical].sort((left, right) => left.top - right.top || left.bottom - right.bottom)
  for (const box of lineBoxes) attachBox(measured, box, false)
  for (const box of smaller) attachBox(measured, box, false)
  for (const box of taller) attachBox(measured, box, true)
  return measured.map((group) => group.line).sort((left, right) => left.top - right.top || left.bottom - right.bottom)
}

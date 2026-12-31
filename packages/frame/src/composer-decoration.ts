export interface MeasuredShadow {
  offsetBlock: number
  blur: number
  spread: number
}

export interface MeasuredDecorationBox {
  top: number
  bottom: number
  borderTop: number
  borderBottom: number
  ruleAbove?: boolean
  ruleBelow?: boolean
  background: boolean
  shadows: MeasuredShadow[]
  outlineWidth: number
  outlineOffset: number
}

export function backgroundPaints(color: string, image: string): boolean {
  if (image !== 'none') return true
  if (color === 'transparent') return false
  const slashAlpha = /\/\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))%?\s*\)$/.exec(color)
  if (slashAlpha && Number(slashAlpha[1]) === 0) return false
  const rgba = /^rgba?\(([^)]+)\)$/.exec(color)
  if (!rgba) return color !== ''
  const parts = rgba[1]?.split(/[\s,/]+/).filter(Boolean) ?? []
  return parts.length < 4 || Number(parts[3]) !== 0
}

export function shadowParts(value: string): string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index]
    if (character === '(') depth += 1
    if (character === ')') depth -= 1
    if (character === ',' && depth === 0) {
      parts.push(value.slice(start, index).trim())
      start = index + 1
    }
  }
  parts.push(value.slice(start).trim())
  return parts
}

export function parseBoxShadows(value: string): MeasuredShadow[] | undefined {
  if (value === 'none') return []
  const shadows: MeasuredShadow[] = []
  for (const part of shadowParts(value)) {
    if (/(^|\s)inset(\s|$)/.test(part)) continue
    const lengths = [...part.matchAll(/(-?(?:\d+(?:\.\d+)?|\.\d+))px\b/g)].map((match) => Number(match[1]))
    if (lengths.length !== 3 && lengths.length !== 4) return undefined
    shadows.push({ offsetBlock: lengths[1] ?? 0, blur: lengths[2] ?? 0, spread: lengths[3] ?? 0 })
  }
  return shadows
}

export function decorationEdges(box: MeasuredDecorationBox): { top?: number; bottom?: number } {
  const outlinePaint = box.outlineWidth > 0
  const outlineReach = outlinePaint ? Math.max(0, box.outlineWidth + box.outlineOffset) : 0
  const topEdges = box.shadows.map((shadow) => box.top + shadow.offsetBlock - shadow.blur - shadow.spread)
  const bottomEdges = box.shadows.map((shadow) => box.bottom + shadow.offsetBlock + shadow.blur + shadow.spread)
  if (box.borderTop > 0 || box.ruleAbove || box.background) topEdges.push(box.top)
  if (box.borderBottom > 0 || box.ruleBelow || box.background) bottomEdges.push(box.bottom)
  if (outlinePaint) {
    topEdges.push(box.top - outlineReach)
    bottomEdges.push(box.bottom + outlineReach)
  }
  return {
    ...(topEdges.length > 0 ? { top: Math.min(...topEdges) } : {}),
    ...(bottomEdges.length > 0 ? { bottom: Math.max(...bottomEdges) } : {}),
  }
}

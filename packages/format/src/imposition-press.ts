export interface PiecePress {
  bleed?: number | undefined
  safe?: number | undefined
}

export function sharedImpositionPress(pieces: readonly { print?: PiecePress | undefined }[]): PiecePress {
  const first = { bleed: pieces[0]?.print?.bleed ?? 0, safe: pieces[0]?.print?.safe ?? 0 }
  for (let index = 1; index < pieces.length; index++) {
    const current = { bleed: pieces[index]?.print?.bleed ?? 0, safe: pieces[index]?.print?.safe ?? 0 }
    for (const field of ['bleed', 'safe'] as const) {
      if (current[field] !== first[field]) {
        throw new RangeError(
          `piece ${String(index + 1)} has print.${field} ${String(current[field])}mm but piece 1 has ${String(first[field])}mm; pieces ` +
            `on one imposition share one bleed and one safe; give the pieces one print.${field}, or print them without imposition, to ` +
            `clear this refusal`,
        )
      }
    }
  }
  return first
}

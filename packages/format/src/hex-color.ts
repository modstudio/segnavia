export interface HexChannels {
  /** Red, green and blue, each from 0 to 1. */
  components: [number, number, number]
  alpha: number
  /** The opaque part as lowercase #rrggbb. */
  opaque: string
}

/** Reads a hex color whose short digits each stand for a doubled pair. */
export function hexChannels(hex: string): HexChannels {
  const raw = hex.slice(1)
  const expanded = raw.length === 3 || raw.length === 4 ? Array.from(raw, (part) => `${part}${part}`).join('') : raw
  const channel = (start: number) => Number.parseInt(expanded.slice(start, start + 2), 16) / 255
  return {
    components: [channel(0), channel(2), channel(4)],
    alpha: expanded.length === 8 ? channel(6) : 1,
    opaque: `#${expanded.slice(0, 6).toLowerCase()}`,
  }
}

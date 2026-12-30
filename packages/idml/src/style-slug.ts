// Text style names follow the format's name rule and are unique across paragraph
// and character styles, which share one record in a style sheet.

export function styleSlug(path: string): string {
  const value = path
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return /^[a-z]/.test(value) ? value : `s-${value}`
}

/** Names each style in the order given; a later collision takes the next free number. */
export function styleSlugs(styles: readonly { id: string; name: string }[]): Map<string, string> {
  const result = new Map<string, string>()
  const taken = new Set<string>()
  for (const style of styles) {
    const base = styleSlug(style.name)
    let candidate = base
    for (let suffix = 2; taken.has(candidate); suffix++) candidate = `${base}-${String(suffix)}`
    taken.add(candidate)
    result.set(style.id, candidate)
  }
  return result
}

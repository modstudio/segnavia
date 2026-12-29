/** A language must resolve to a script that Unicode can match on individual letters. */
export function languageScript(tag: string): string | undefined {
  try {
    const script = new Intl.Locale(tag).maximize().script
    if (!script) return undefined
    new RegExp(`\\p{Script=${script}}`, 'u')
    return script
  } catch {
    return undefined
  }
}

export function languageConflict(languages: Record<string, unknown>): { tag: string; message: string } | undefined {
  const scripts = new Map<string, string>()
  for (const tag of Object.keys(languages)) {
    const script = languageScript(tag)
    if (!script) return { tag, message: 'use a language tag with a determinable Unicode script to clear this refusal' }
    const previous = scripts.get(script)
    if (previous !== undefined) {
      return { tag, message: `${tag} and ${previous} both use ${script}; keep one entry per script to clear this refusal` }
    }
    scripts.set(script, tag)
  }
  return undefined
}

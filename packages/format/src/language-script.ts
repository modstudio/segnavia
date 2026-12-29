const composites: Record<string, string[]> = {
  Hans: ['Hani'],
  Hant: ['Hani'],
  Hanb: ['Hani', 'Bopo'],
  Jpan: ['Hani', 'Hira', 'Kana'],
  Hrkt: ['Hira', 'Kana'],
  Kore: ['Hang', 'Hani'],
  Jamo: ['Hang'],
  Latf: ['Latn'],
  Latg: ['Latn'],
  Aran: ['Arab'],
  Syre: ['Syrc'],
  Syrj: ['Syrc'],
  Syrn: ['Syrc'],
  Cyrs: ['Cyrl'],
  Geok: ['Geor'],
}

function scriptsFor(script: string): string[] {
  return composites[script] ?? [script]
}

export function scriptMatcher(script: string): RegExp {
  return new RegExp(
    scriptsFor(script)
      .map((part) => `\\p{Script_Extensions=${part}}`)
      .join('|'),
    'u',
  )
}

const rtlScripts = new Set(
  (
    'Adlm Arab Armi Avst Chrs Elym Hatr Hebr Hung Khar Lydi Mand Mani Mend Merc Mero Nkoo Narb Nbat Orkh ' +
    'Ougr Palm Phli Phlp Phnx Prti Rohg Samr Sarb Sogd Sogo Syrc Thaa Yezi'
  ).split(' '),
)

export function scriptDirection(script: string): 'ltr' | 'rtl' {
  return scriptsFor(script).some((part) => rtlScripts.has(part)) ? 'rtl' : 'ltr'
}

/** A language must resolve to a script that Unicode can match on individual letters. */
export function scriptOfLanguage(tag: string): string | undefined {
  try {
    const script = new Intl.Locale(tag).maximize().script
    if (!script) return undefined
    scriptMatcher(script)
    return script
  } catch {
    return undefined
  }
}

export function languageConflict(languages: Record<string, unknown>): { tag: string; message: string } | undefined {
  const scripts = new Map<string, string>()
  for (const tag of Object.keys(languages)) {
    const script = scriptOfLanguage(tag)
    if (!script) return { tag, message: 'use a language tag with a determinable Unicode script to clear this refusal' }
    for (const part of scriptsFor(script)) {
      const previous = scripts.get(part)
      if (previous !== undefined) {
        return { tag, message: `${tag} and ${previous} both use ${part}; keep one entry per script to clear this refusal` }
      }
      scripts.set(part, tag)
    }
  }
  return undefined
}

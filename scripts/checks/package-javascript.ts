import { RUNTIME_EMPTY_TYPE_ENTRIES } from '../../architecture.ts'

export function assertEmptyTypeEntry(packageName: string, exportName: string, javascript: string): void {
  if (!RUNTIME_EMPTY_TYPE_ENTRIES.some((entry) => entry.packageName === packageName && entry.exportName === exportName)) return
  const source = new Bun.Transpiler({ loader: 'js' }).scan(javascript)
  const withoutComments = javascript.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '').trim()
  if (source.imports.length > 0 || (withoutComments !== '' && withoutComments !== 'export {};')) {
    throw new Error(`@segnavia/${packageName}${exportName.slice(1)} must contain no runtime statements; expected only an empty export {}.`)
  }
}

export function assertComposerScriptIdentifiers(script: string): void {
  const renamed = new Set(script.match(/\b[A-Za-z_$][\w$]*\$\d+\b/g) ?? [])
  for (const identifier of renamed) {
    const escaped = identifier.replaceAll('$', '\\$')
    if (new RegExp(`\\b(?:function|class|var|let|const)\\s+${escaped}\\b`).test(script)) continue
    throw new Error(`@segnavia/frame composer script refers to undefined bundled identifier ${identifier}.`)
  }
}

export function composerScriptExport(module: unknown): string {
  if (typeof module !== 'object' || module === null || !('COMPOSER_SCRIPT' in module) || typeof module.COMPOSER_SCRIPT !== 'string') {
    throw new Error('@segnavia/frame/composer must export its composer script as a string.')
  }
  return module.COMPOSER_SCRIPT
}

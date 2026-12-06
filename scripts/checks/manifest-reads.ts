import type { Finding, Workspace } from './rules.ts'

function packageName(specifier: string): string {
  const parts = specifier.split('/')
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : (parts[0] ?? specifier)
}

export function checkManifestReads(workspace: Workspace, all?: Map<string, Workspace>): Finding[] {
  return (workspace.rule.reads ?? []).flatMap((specifier) => {
    const name = packageName(specifier)
    const target = all?.get(name)
    const subpath = specifier === name ? '.' : `.${specifier.slice(name.length)}`
    if (!target || target.exports.includes(subpath)) return []
    return [
      {
        rule: 'architecture',
        path: 'architecture.ts',
        message: `${workspace.name} reads ${specifier}, which is not an entry point ${name} exports; export that entry point or remove the read to clear this refusal.`,
      },
    ]
  })
}

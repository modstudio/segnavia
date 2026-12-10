let importSequence = 0

function base64Source(source: string): string {
  let binary = ''
  for (const byte of new TextEncoder().encode(source)) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function moduleRecord(value: unknown, names: readonly string[], functionsOnly: boolean): object {
  if (!isRecord(value)) throw new Error('Serialized script did not export a module object.')
  const defaultKey = 'default'
  const wrapperDefault = value[defaultKey]
  const hasNamedExports = names.every((name) => Object.hasOwn(value, name))
  if (!hasNamedExports && wrapperDefault !== null && typeof wrapperDefault === 'object')
    return moduleRecord(wrapperDefault, names, functionsOnly)
  for (const name of names) {
    const entry = Object.entries(value).find(([key]) => key === name)
    if (!entry || (functionsOnly && typeof entry[1] !== 'function'))
      throw new Error(
        `Serialized script did not export ${JSON.stringify(name)}${functionsOnly ? ' as a function' : ''}; ` +
          `exports: ${Object.keys(value).join(',')}; default: ${typeof wrapperDefault} ${String(wrapperDefault).slice(0, 80)}.`,
      )
  }
  return value
}

async function importSource(source: string): Promise<unknown> {
  importSequence += 1
  const uniqueSource = `${source}\n// evaluation ${String(importSequence)}`
  const moduleUrl = 'data:text/javascript;base64,' + base64Source(uniqueSource)
  const loaded: unknown = await import(moduleUrl)
  return loaded
}

export function evaluateScript<T extends object>(script: string, names: readonly string[]): Promise<T>
export async function evaluateScript(script: string, names: readonly string[]): Promise<object> {
  // Keep classic-script declaration semantics inside the data URL module: direct module scope
  // rejects the var aliases of function declarations that shipped frame scripts intentionally use.
  const source = `export default (function(){\n${script}\nreturn {${names.join(',')}}\n})()`
  return moduleRecord(await importSource(source), names, true)
}

export function evaluateModuleSource<T extends object>(source: string, names: readonly string[]): Promise<T>
export async function evaluateModuleSource(source: string, names: readonly string[]): Promise<object> {
  return moduleRecord(await importSource(source), names, false)
}

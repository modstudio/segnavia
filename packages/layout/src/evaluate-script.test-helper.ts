let importSequence = 0

function base64Source(source: string): string {
  let binary = ''
  for (const byte of new TextEncoder().encode(source)) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function moduleRecord<Template extends Record<string, unknown>>(
  value: unknown,
  template: Template,
  functionsOnly: boolean,
): Template {
  if (!isRecord(value)) throw new Error('Serialized script did not export a module object.')
  const names = Object.keys(template)
  const defaultKey = 'default'
  const wrapperDefault = value[defaultKey]
  const hasNamedExports = names.every((name) => Object.hasOwn(value, name))
  if (!hasNamedExports && wrapperDefault !== null && typeof wrapperDefault === 'object')
    return moduleRecord(wrapperDefault, template, functionsOnly)
  for (const name of names) {
    const entry = Object.entries(value).find(([key]) => key === name)
    const expected = template[name]
    const wrongFunction =
      functionsOnly &&
      (typeof entry?.[1] !== 'function' || typeof expected !== 'function' || entry[1].length !== expected.length)
    if (!entry || wrongFunction)
      throw new Error(
        `Serialized script did not export ${JSON.stringify(name)}${functionsOnly ? ' as a function with matching arity' : ''}; ` +
          `exports: ${Object.keys(value).join(',')}; default: ${typeof wrapperDefault} ${String(wrapperDefault).slice(0, 80)}.`,
      )
    Reflect.set(template, name, entry[1])
  }
  return template
}

async function importSource(source: string): Promise<unknown> {
  importSequence += 1
  const uniqueSource = `${source}\n// evaluation ${String(importSequence)}`
  const moduleUrl = `data:text/javascript;base64,${base64Source(uniqueSource)}`
  const loaded: unknown = await import(moduleUrl)
  return loaded
}

export async function evaluateScript<Template extends Record<string, (...args: never[]) => unknown>>(
  script: string,
  template: Template,
): Promise<Template> {
  // Keep classic-script declaration semantics inside the data URL module: direct module scope
  // rejects the var aliases of function declarations that shipped frame scripts intentionally use.
  const source = `export default (function(){\n${script}\nreturn {${Object.keys(template).join(',')}}\n})()`
  return moduleRecord(await importSource(source), template, true)
}

export async function evaluateModuleSource<Template extends Record<string, unknown>>(
  source: string,
  template: Template,
): Promise<Template> {
  return moduleRecord(await importSource(source), template, false)
}

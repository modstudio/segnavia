// Fails the build when a page script reads a function the record step missed:
// a host's bundler would rename it and the page would not find it.

import path from 'node:path'
import ts from 'typescript'
import { declarations, distModules, parse } from './declarations.mjs'
import { GENERATORS, generatePageScripts } from './generators.mjs'

const root = path.resolve(import.meta.dirname, '../..')
const modules = distModules(root)
const found = declarations(modules)
const unrecorded = new Set()
const native = Function.prototype.toString
// A recorded function answers with its own toString and never reaches this one.
Function.prototype.toString = function () {
  const text = native.call(this)
  if (text.endsWith('{ [native code] }')) return text
  const held = found.get(text) ?? []
  for (const { binding, file } of held) unrecorded.add(`${binding?.reference ?? this.name} (${path.relative(root, file)})`)
  if (held.length === 0) unrecorded.add(`${this.name || 'an unnamed function'} (${text.slice(0, 80)})`)
  return text
}
const generated = await generatePageScripts(root)
Function.prototype.toString = native

const failures = [...unrecorded].map(
  (name) =>
    `${name} goes into a page script but its source is not recorded. Declare it at its module's top level, before any ` +
    'module-level code that builds a script from it, and generate that script in scripts/page-functions/generators.mjs.',
)

const listed = new Set(GENERATORS.map(([file, name]) => `${path.join(root, 'packages', file)}:${name}`))
const exportedGenerator = /Script$|^embedded.*(Functions|Bounds)$/

for (const file of modules) {
  for (const name of exportedNames(parse(file))) {
    if (!exportedGenerator.test(name) || listed.has(`${file}:${name}`)) continue
    failures.push(
      `${name} (${path.relative(root, file)}) looks like a page-script generator that nothing runs here; ` +
        'add it to scripts/page-functions/generators.mjs.',
    )
  }
}

// The names a module declares itself and exports.
function exportedNames(source) {
  const declared = new Set(source.statements.filter(ts.isFunctionDeclaration).map((statement) => statement.name?.text))
  return source.statements
    .filter(ts.isExportDeclaration)
    .flatMap((statement) => (statement.exportClause && ts.isNamedExports(statement.exportClause) ? statement.exportClause.elements : []))
    .map((element) => (element.propertyName ?? element.name).text)
    .filter((name) => declared.has(name))
}

// A whole script that does not parse never runs, so it could report nothing.
for (const { label, name, result } of generated) {
  if (name !== 'composerScript' && name !== 'layoutRuntimeScript') continue
  try {
    new Function(result)
  } catch (error) {
    failures.push(`${label} does not parse: ${error.message}. Check the recorded functions it embeds.`)
  }
}

if (failures.length > 0) {
  console.error(failures.join('\n'))
  process.exit(1)
}
console.log('Every page script reads only recorded functions.')

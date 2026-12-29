// Records, in the built packages, the name and source of every function a page
// script is assembled from. A host's bundler renames and splits these functions;
// the recorded strings keep fn.name and fn.toString() as they were built, so the
// functions still find one another inside the page.

import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { declarations, distModules } from './declarations.mjs'
import { generatePageScripts, UNREACHABLE_PAGE_FUNCTIONS } from './generators.mjs'

const HELPER = '__segnaviaRecord'
const HELPER_SOURCE = `function ${HELPER}(fn,name,source){Object.defineProperties(fn,{name:{value:name,configurable:true},toString:{value:()=>source,configurable:true}})}`

const root = path.resolve(import.meta.dirname, '../..')
const found = declarations(distModules(root))
const read = new Set()
const native = Function.prototype.toString
Function.prototype.toString = function () {
  const text = native.call(this)
  if (found.has(text)) read.add(text)
  return text
}
await generatePageScripts(root)
Function.prototype.toString = native

const records = new Map()
const add = (held) => {
  if (!held.binding?.name) {
    throw new Error(
      `A page script reads a function in ${path.relative(root, held.file)} that has no module-level name: ` +
        `${held.text.slice(0, 120)}. Declare it at the module's top level so its name and source can be recorded.`,
    )
  }
  const entries = records.get(held.file) ?? new Map()
  entries.set(held.binding.reference, held)
  records.set(held.file, entries)
}
for (const text of read) for (const held of found.get(text)) add(held)
for (const { file, name } of UNREACHABLE_PAGE_FUNCTIONS) {
  const full = path.join(root, 'packages', file)
  const held = [...found.values()].flat().find((entry) => entry.file === full && entry.binding?.reference === name)
  if (!held) throw new Error(`${file} no longer declares ${name}; update scripts/page-functions/generators.mjs.`)
  add(held)
}

let count = 0
for (const [file, entries] of records) {
  const code = readFileSync(file, 'utf8')
  const source = [...entries.values()][0].source
  const imports = source.statements.filter(ts.isImportDeclaration)
  const top = imports.length > 0 ? imports.at(-1).end : 0
  const insertions = new Map()
  for (const { binding, text } of entries.values()) {
    const at = binding.hoisted ? top : binding.statement.end
    const call = `${HELPER}(${binding.reference},${JSON.stringify(binding.name)},${JSON.stringify(text)});`
    insertions.set(at, [...(insertions.get(at) ?? []), call])
    count++
  }
  let next = code
  for (const [at, calls] of [...insertions].sort(([a], [b]) => b - a)) {
    next = `${next.slice(0, at)}\n${calls.join('\n')}\n${next.slice(at)}`
  }
  writeFileSync(file, `${next}\n${HELPER_SOURCE}\n`)
}
console.log(`Recorded ${count} page functions in ${records.size} built modules.`)

// Finds every function declared in the built packages, keyed by the source text
// that Function.prototype.toString returns for it under Node.

import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

export function distModules(root) {
  const packages = path.join(root, 'packages')
  return readdirSync(packages).flatMap((name) => {
    const dist = path.join(packages, name, 'dist')
    return readdirSync(dist, { recursive: true })
      .map(String)
      .filter((file) => file.endsWith('.js') && !file.startsWith('browser'))
      .map((file) => path.join(dist, file))
  })
}

export function parse(file) {
  return ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS)
}

function sourceText(node, source) {
  const keywords = (ts.canHaveModifiers(node) ? (ts.getModifiers(node) ?? []) : []).filter(
    (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword || modifier.kind === ts.SyntaxKind.DefaultKeyword,
  )
  const start = keywords.length > 0 ? ts.skipTrivia(source.text, keywords.at(-1).end) : node.getStart(source)
  return source.text.slice(start, node.end)
}

function propertyKey(node) {
  return ts.isIdentifier(node) || ts.isStringLiteral(node) || ts.isNumericLiteral(node) ? node.text : undefined
}

// One step outwards from a function held in an object or array literal: the key
// that reaches it, and the node that holds that literal.
function memberStep(current) {
  const parent = current.parent
  if (ts.isArrayLiteralExpression(parent)) return { key: parent.elements.indexOf(current), name: '', next: parent }
  const method = ts.isMethodDeclaration(current)
  if (!method && !ts.isPropertyAssignment(parent)) return undefined
  const key = propertyKey((method ? current : parent).name)
  return key === undefined ? { unreachable: true } : { key, name: key, next: method ? parent : parent.parent }
}

function variableBinding(current, keys, name) {
  const parent = current.parent
  if (!ts.isVariableDeclaration(parent) || !ts.isIdentifier(parent.name)) return undefined
  const statement = parent.parent.parent
  if (!ts.isVariableStatement(statement) || !ts.isSourceFile(statement.parent)) return undefined
  const reference = `${parent.name.text}${keys.map((key) => `[${JSON.stringify(key)}]`).join('')}`
  return { reference, name: name ?? parent.name.text, statement, hoisted: false }
}

// The expression that reaches a function from its module's top level, with the
// name the engine gives it and the statement after which it exists.
function binding(node) {
  if (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) {
    if (!ts.isSourceFile(node.parent) || !node.name) return undefined
    return { reference: node.name.text, name: node.name.text, statement: node, hoisted: ts.isFunctionDeclaration(node) }
  }
  let current = node
  const keys = []
  let name = ts.isFunctionExpression(node) && node.name ? node.name.text : undefined
  for (;;) {
    if (ts.isParenthesizedExpression(current.parent)) {
      current = current.parent
      continue
    }
    const step = memberStep(current)
    if (!step) return variableBinding(current, keys, name)
    if (step.unreachable) return undefined
    name ??= step.name
    keys.unshift(step.key)
    current = step.next
  }
}

function functionNode(node) {
  return (
    ts.isFunctionDeclaration(node) ||
    ts.isFunctionExpression(node) ||
    ts.isArrowFunction(node) ||
    ts.isMethodDeclaration(node) ||
    ts.isClassDeclaration(node)
  )
}

export function declarations(files) {
  const found = new Map()
  for (const file of files) {
    const source = parse(file)
    const visit = (node) => {
      if (functionNode(node)) {
        const text = sourceText(node, source)
        const held = found.get(text) ?? []
        held.push({ file, source, text, binding: binding(node) })
        found.set(text, held)
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
  }
  return found
}

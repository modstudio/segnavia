// Keeps the functions a frame script embeds from replacing one another. Embedded
// functions are concatenated into one script scope. A function declaration is
// hoisted, so a second declaration of its name, or a var of that name anywhere
// in the scope, replaces it for every caller: a helper split out of one module
// is silently overwritten by an unrelated helper of the same name. A var
// assigned twice is not refused, because scripts deliberately rebind a name
// after aliasing its first value.

import ts from 'typescript'
import type { Finding } from './rules.ts'

interface Definition {
  name: string
  text: string
  declared: boolean
}

function scopeBody(source: ts.SourceFile): ts.Node {
  const [only] = source.statements
  if (source.statements.length !== 1 || !only || !ts.isExpressionStatement(only)) return source
  let call = only.expression
  while (ts.isParenthesizedExpression(call)) call = call.expression
  if (!ts.isCallExpression(call)) return source
  let callee: ts.Expression = call.expression
  while (ts.isParenthesizedExpression(callee)) callee = callee.expression
  return ts.isFunctionExpression(callee) ? callee.body : source
}

function variableDefinitions(list: ts.VariableDeclarationList, source: ts.SourceFile): Definition[] {
  if ((list.flags & ts.NodeFlags.BlockScoped) !== 0) return []
  return list.declarations.flatMap((declaration) => {
    const value = declaration.initializer
    // A name bound to another name is an alias, which repeats a definition rather than replacing it.
    if (!ts.isIdentifier(declaration.name) || !value || ts.isIdentifier(value)) return []
    return [{ name: declaration.name.text, text: value.getText(source), declared: false }]
  })
}

// Collects the scope's function declarations and its vars, which hoist out of
// blocks but not out of the functions that hold them.
function scopeDefinitions(body: ts.Node, source: ts.SourceFile): Definition[] {
  const found: Definition[] = []
  const visit = (node: ts.Node, top: boolean): void => {
    if (ts.isFunctionDeclaration(node)) {
      if (top && node.name) found.push({ name: node.name.text, text: node.getText(source), declared: true })
      return
    }
    if (ts.isFunctionLike(node) || ts.isClassLike(node)) return
    if (ts.isVariableDeclarationList(node)) found.push(...variableDefinitions(node, source))
    ts.forEachChild(node, (child) => {
      visit(child, false)
    })
  }
  ts.forEachChild(body, (child) => {
    visit(child, true)
  })
  return found
}

export function checkEmbeddedScope(label: string, script: string): Finding[] {
  const source = ts.createSourceFile('embedded.js', script, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS)
  const byName = new Map<string, Definition[]>()
  for (const definition of scopeDefinitions(scopeBody(source), source)) {
    byName.set(definition.name, [...(byName.get(definition.name) ?? []), definition])
  }
  return [...byName]
    .filter(([, held]) => held.some((definition) => definition.declared) && new Set(held.map((definition) => definition.text)).size > 1)
    .map(([name]) => ({
      rule: 'embedded-scope',
      path: label,
      message:
        `${name} is a function declaration that another definition of the same name replaces in one embedded script scope; ` +
        'rename one of them to clear this refusal.',
    }))
}

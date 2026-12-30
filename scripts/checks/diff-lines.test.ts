import { describe, expect, test } from 'bun:test'
import { parseChangedLines } from './diff-lines.ts'

const file = (path: string, ...hunks: string[]): string =>
  [`diff --git a/${path} b/${path}`, `--- a/${path}`, `+++ b/${path}`, ...hunks].join('\n')

const numbers = (lines: ReadonlyMap<string, ReadonlySet<number>>): Record<string, number[]> =>
  Object.fromEntries([...lines].map(([path, set]) => [path, [...set]]))

function read(diff: string) {
  const { added, modified } = parseChangedLines(diff)
  return { added: numbers(added), modified: numbers(modified) }
}

describe('changed lines', () => {
  test('separates pure additions from replacements and numbers the head side', () => {
    const diff = file('source.ts', '@@ -2 +2,2 @@', '-old', '+new', '+more', '@@ -8,0 +10 @@ function f() {', '+added')
    expect(read(diff)).toEqual({ added: { 'source.ts': [10] }, modified: { 'source.ts': [2, 3] } })
  })

  test('leaves out a moved line, ignoring whitespace, once for each removal', () => {
    const removal = file('first.ts', '@@ -3 +2,0 @@', '-  const a = 1')
    const addition = file('second.ts', '@@ -0,0 +1,2 @@', '+const a = 1', '+const a = 1')
    expect(read([addition, removal].join('\n'))).toEqual({ added: { 'second.ts': [2] }, modified: {} })
  })

  test('keeps a replacement line modified and leaves the removal to the real move', () => {
    const removal = file('other.ts', '@@ -1 +0,0 @@', '-shared')
    const replacement = file('source.ts', '@@ -1 +1 @@', '-local', '+shared')
    const move = file('moved.ts', '@@ -0,0 +1 @@', '+shared')
    expect(read([removal, replacement, move].join('\n'))).toEqual({ added: {}, modified: { 'source.ts': [1] } })
  })

  test('reads content that looks like a header as content', () => {
    const diff = file('source.ts', '@@ -1 +1,2 @@', '--- a', '+++ b', '+@@ -1 +1 @@', '\\ No newline at end of file')
    expect(read(diff)).toEqual({ added: {}, modified: { 'source.ts': [1, 2] } })
  })

  test('refuses a patch it cannot read', () => {
    expect(() => parseChangedLines('@@@ -1 -1 +1 @@@')).toThrow('Could not read diff hunk')
    expect(() => parseChangedLines(file('source.ts', '@@ -1 +1 @@', ' context'))).toThrow('Could not read diff line')
    expect(() => parseChangedLines(file('source.ts', '@@ -0,0 +1,2 @@', '+one'))).toThrow()
    expect(() => parseChangedLines('+++ "b/odd\\tname.ts"')).toThrow('Could not read the path')
  })
})

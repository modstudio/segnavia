/** The head-side line numbers a change wrote, by path. A moved line is not added. */
export type LineNumbers = ReadonlyMap<string, ReadonlySet<number>>

export interface ChangedLines {
  added: LineNumbers
  modified: LineNumbers
}

interface NewLine {
  kind: keyof ChangedLines
  line: number
  path: string
  text: string
}

interface ParsedDiff {
  written: NewLine[]
  removed: string[]
}

interface Hunk {
  oldCount: number
  newStart: number
  newCount: number
}

const HUNK_HEADER = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/u

function headPath(header: string): string | undefined {
  // Git ends a header path that holds a space with a tab.
  const target = header.slice('+++ '.length).replace(/\t$/u, '')
  if (target === '/dev/null') return undefined
  if (!target.startsWith('b/')) throw new Error(`Could not read the path in diff header '${header}'.`)
  return target.slice('b/'.length)
}

function hunkAt(header: string): Hunk {
  const match = HUNK_HEADER.exec(header)
  if (!match) throw new Error(`Could not read diff hunk '${header}'.`)
  return { oldCount: Number(match[1] ?? 1), newStart: Number(match[2]), newCount: Number(match[3] ?? 1) }
}

function readHunk(rows: Iterator<string>, path: string | undefined, hunk: Hunk, parsed: ParsedDiff): void {
  let oldLeft = hunk.oldCount
  let offset = 0
  while (oldLeft > 0 || offset < hunk.newCount) {
    const row = rows.next()
    if (row.done) throw new Error('The diff ended inside a hunk.')
    const marker = row.value[0]
    if (marker === '\\') continue
    const text = row.value.slice(1)
    if (marker === '-' && oldLeft > 0) {
      parsed.removed.push(text)
      oldLeft -= 1
      continue
    }
    if (marker !== '+' || offset >= hunk.newCount || path === undefined) {
      throw new Error(`Could not read diff line '${row.value}'.`)
    }
    const kind = hunk.oldCount === 0 ? 'added' : 'modified'
    parsed.written.push({ kind, path, line: hunk.newStart + offset, text })
    offset += 1
  }
}

function parseDiff(diff: string): ParsedDiff {
  const parsed: ParsedDiff = { written: [], removed: [] }
  const rows = diff.split('\n')[Symbol.iterator]()
  let path: string | undefined
  for (let row = rows.next(); !row.done; row = rows.next()) {
    if (row.value.startsWith('diff ')) path = undefined
    else if (row.value.startsWith('+++ ')) path = headPath(row.value)
    else if (row.value.startsWith('@@')) readHunk(rows, path, hunkAt(row.value), parsed)
  }
  return parsed
}

function withoutWhitespace(text: string): string {
  return text.replace(/\s+/gu, '')
}

function countTexts(texts: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const text of texts) {
    const key = withoutWhitespace(text)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}

/** Reads a `git diff -U0` with `a/` and `b/` prefixes and unquoted paths. */
export function parseChangedLines(diff: string): ChangedLines {
  const { written, removed } = parseDiff(diff)
  const movable = countTexts(removed)
  const lines = { added: new Map<string, Set<number>>(), modified: new Map<string, Set<number>>() }
  for (const { kind, path, line, text } of written) {
    const key = withoutWhitespace(text)
    const count = movable.get(key) ?? 0
    // A line removed elsewhere and inserted here has moved; each removal pays for one. A replacement
    // line is already held to the base budget, so it takes no removal from a real move.
    if (kind === 'added' && count > 0) {
      movable.set(key, count - 1)
      continue
    }
    const numbers = lines[kind].get(path) ?? new Set<number>()
    numbers.add(line)
    lines[kind].set(path, numbers)
  }
  return lines
}

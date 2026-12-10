import type { Document } from './document.ts'

type IdentifiedNodes = Document['children']
type BookSample = (seed: number) => Document

function insert(held: IdentifiedNodes, seed: number, sampleBook: BookSample): boolean {
  const sample = sampleBook(seed + 20_000).children[0]
  if (sample?.type !== 'part') return false
  held.push({ ...sample, id: `part-${String(seed + 20_000)}`, name: 'part', children: [] })
  return true
}

function remove(held: IdentifiedNodes): boolean {
  if (held.length < 2) return false
  const index = held.findIndex((node) => 'children' in node && Array.isArray(node.children) && node.children.length > 0)
  if (index >= 0) held.splice(index, 1)
  return index >= 0
}

function reorder(held: IdentifiedNodes): boolean {
  if (held.length <= 1) return false
  const first = held[0]
  const second = held[1]
  if (first === undefined || second === undefined) return false
  held.splice(0, 2, second, first)
  return true
}

function moveAcross(held: IdentifiedNodes, seed: number, sampleBook: BookSample): boolean {
  const source = held.find((node) => node.type === 'part')
  if (!source || !('children' in source) || source.children.length < 2) return false
  const parent = sampleBook(seed + 30_000).children.find((node) => node.type === 'part')
  if (parent === undefined || !('children' in parent)) return false
  const child = source.children.shift()
  if (child === undefined) return false
  held.push({ ...parent, id: `part-${String(seed + 30_000)}`, name: 'part', children: [child] })
  return true
}

export function bookStructureEdit(
  edited: Document,
  mode: 'insert' | 'remove' | 'within' | 'across',
  seed: number,
  sampleBook: BookSample,
): boolean {
  if (edited.kind !== 'book') return false
  const root = edited.children
  const firstRoot = root[0]
  const held = firstRoot?.type === 'division' && root.every((node) => node.type === 'division') ? firstRoot.children : root
  if (mode === 'insert') return insert(held, seed, sampleBook)
  if (mode === 'remove') return remove(held)
  if (mode === 'within') return reorder(held)
  return moveAcross(held, seed, sampleBook)
}

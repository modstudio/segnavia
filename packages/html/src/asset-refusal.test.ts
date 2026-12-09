import { expect, test } from 'bun:test'
import { scriptsOffRefusal, srcsetAssetRefusal } from './asset-refusal.ts'

function requireRefusal(value: ReturnType<typeof srcsetAssetRefusal>) {
  if (value === '') throw new Error('Expected an asset refusal.')
  return value
}

test('identifies who can act on html-specific refusal advice', () => {
  expect(scriptsOffRefusal('https://scripts.example/a.js').adviceFor).toBe('host')
  const unreadable = srcsetAssetRefusal('bad srcset', undefined, false, {}, () => false)
  expect(requireRefusal(unreadable).adviceFor).toBe('author')
})

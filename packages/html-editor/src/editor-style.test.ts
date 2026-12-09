import './prosemirror-environment.test-helper.ts'
import { describe, expect, test } from 'bun:test'
import { EDITOR_CSS } from './editor-css.ts'

function selectors(): string[] {
  return Array.from(EDITOR_CSS.matchAll(/(?:^|[}\n])\s*([^{}@]+)\{/g))
    .map((match) => (match[1] ?? '').trim())
    .filter(Boolean)
}

function selectorsFit(pattern: RegExp): boolean {
  return selectors()
    .flatMap((selector) => selector.split(','))
    .every((selector) => pattern.test(selector.trim()))
}

function colorsUseFallbacks(): boolean {
  return (EDITOR_CSS.match(/#[0-9a-f]{3,8}\b|rgb\(/gi) ?? []).every((color) =>
    new RegExp(`var\\(--segnavia-[a-z-]+,${color.replace('(', '\\(')}`).test(EDITOR_CSS),
  )
}

describe('HTML editor styles', () => {
  test('every selector sits wholly inside :where()', () => {
    expect(selectors().length).toBeGreaterThan(2)
    expect(selectorsFit(/^:where\(.*\)$/)).toBe(true)
  })

  test('selectors are scoped to the styled HTML editor and colors use Segnavia fallbacks', () => {
    expect(selectorsFit(/:host\(segnavia-html-editor:not\(\[unstyled\]\)\)/)).toBe(true)
    expect(colorsUseFallbacks()).toBe(true)
  })
})

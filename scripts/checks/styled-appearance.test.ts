import { describe, expect, test } from 'bun:test'
import { APPEARANCE_EXCEPTIONS, APPEARANCE_PROPERTIES, checkStyledAppearance } from './styled-appearance.ts'

describe('styled appearance', () => {
  test('accepts geometry, behavior and the documented accessibility paints', () => {
    const text = ':host{display:grid;outline:2px solid currentColor}.marker{background:currentColor}.hidden{opacity:0}iframe{border:0}'
    expect(checkStyledAppearance([{ path: 'styled.ts', text }])).toEqual([])
    expect(APPEARANCE_PROPERTIES).toContain('color-scheme')
    expect(APPEARANCE_EXCEPTIONS.every((exception) => exception.reason.length > 0)).toBe(true)
  })

  test('fails when caption declares a color', () => {
    expect(checkStyledAppearance([{ path: 'packages/frame/src/caption.ts', text: ':host{display:block;color:red}' }])).toEqual([
      {
        rule: 'styled-appearance',
        path: 'packages/frame/src/caption.ts',
        message: 'color:red declares library appearance; move it to host CSS.',
      },
    ])
  })

  test.each(['background:red', 'border-radius:4px', 'font-size:13px', 'transition:opacity 1s', 'opacity:.5', 'outline:none'])(
    'fails on %s',
    (declaration) => expect(checkStyledAppearance([{ path: 'styled.ts', text: `a{${declaration}}` }])).toHaveLength(1),
  )

  test.each(['fill:red', 'stroke:#000'])('fails on SVG paint %s', (declaration) =>
    expect(checkStyledAppearance([{ path: 'styled.ts', text: `svg{${declaration}}` }])).toHaveLength(1),
  )

  test('fails on an undefined private token read', () => {
    expect(checkStyledAppearance([{ path: 'packages/frame/src/authoring-style.ts', text: 'label{color:var(--_line)}' }])).toContainEqual({
      rule: 'styled-appearance',
      path: 'packages/frame/src/authoring-style.ts',
      message: '--_line is read but is not defined or an allowed public geometry property.',
    })
  })
})

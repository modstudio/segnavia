import { expect, test } from 'bun:test'
import { StyleSheet } from '@segnavia/format'
import { applyLanguageStyles } from './language-styles.ts'

const open = '<p class="segnavia-style-body"'

test('keeps the inherited final words across inline boundaries without counting note calls', () => {
  const sheet = StyleSheet.parse({
    textStyles: { base: { kind: 'paragraph', keepLastWords: 2 }, body: { kind: 'paragraph', basedOn: 'base' } },
  })
  const source = { style: sheet }
  const marker = '<span data-segnavia-keep-last-words style="text-wrap-mode:nowrap;hyphens:none">'
  const last = 'בְּרֵאשִׁ֖ית־בָּרָ֣א'
  const note = '<sup class="segnavia-note-ref"><a href="#n">1</a></sup>'
  const input = `${open}>one <em>two ${last}</em> end${note}</p>`
  expect(applyLanguageStyles(input, source)).toBe(`${open}>one <em>two ${marker}${last}</span></em>${marker} end${note}</span></p>`)
  for (const value of [`${last} end`, 'one two<br>three four']) {
    const short = `${open}>${value}</p>`
    expect(applyLanguageStyles(short, source)).toBe(short)
  }
  expect(applyLanguageStyles(`${open}>one<br>two three four</p>`, source)).toBe(`${open}>one<br>two ${marker}three four</span></p>`)
})

test('keepLastWords leaves a container of several blocks unwrapped', () => {
  const style = StyleSheet.parse({ textStyles: { kept: { kind: 'paragraph', keepLastWords: 2 } } })
  const html = '<div class="segnavia-style-kept"><p>one two three</p><p>four five six</p></div>'
  expect(applyLanguageStyles(html, { style })).not.toContain('data-segnavia-keep-last-words')
})

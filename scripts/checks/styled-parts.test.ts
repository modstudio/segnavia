import { describe, expect, test } from 'bun:test'
import { checkStyledParts, type StyledPartsInput, styledDeviceNames, styledElementNames, styledElementSource } from './styled-parts.ts'

const documentation = `
<!-- styled-parts:start -->
| Element | Parts |
| --- | --- |
| \`segnavia-caption\` | \`caption\`, \`word\`, \`word-current\`, \`word-spoken\` |
| \`segnavia-device\` | \`device-desktop\`, \`device-option\`, \`device-phone\` |
| \`segnavia-player\` | \`body\`, \`play-button\` |
<!-- styled-parts:end -->`

const input: StyledPartsInput = {
  docsPath: 'docs/architecture.md',
  documentation,
  elements: ['segnavia-caption', 'segnavia-device', 'segnavia-player'],
  devices: ['desktop', 'phone'],
  sources: {
    'segnavia-caption': {
      path: 'caption.ts',
      text: `return '<p part="caption"></p>'; span.setAttribute('part', \`word\${mark ? \` word-\${mark}\` : ''}\`)`,
    },
    'segnavia-device': { path: 'device.ts', text: `<button part="device-option device-\${device}">` },
    'segnavia-player': { path: 'player.ts', text: '<div part="body"><x exportparts="button:play-button"></x>' },
  },
}

describe('styled parts', () => {
  test('accepts the documented parts for every styled element', () => {
    expect(checkStyledParts(input)).toEqual([])
  })

  test('fails when a source part is renamed without changing the table', () => {
    const sources = { ...input.sources, 'segnavia-player': { path: 'player.ts', text: '<div part="shell"><x exportparts="button:play-button"></x>' } }
    expect(checkStyledParts({ ...input, sources }).map((finding) => finding.message)).toEqual([
      'segnavia-player parts differ from its source: add shell; remove body.',
    ])
  })

  test('reads the styled registry and isolates class sources', () => {
    expect(styledElementNames("export const STYLED_ELEMENTS = { player: 'segnavia-player', play: 'segnavia-play' } as const")).toEqual([
      'segnavia-player',
      'segnavia-play',
    ])
    expect(styledElementSource('export class One { part = "one" }\nexport class Two { part = "two" }', 'One')).toContain('part = "one"')
    expect(styledElementSource('export class One { part = "one" }\nexport class Two { part = "two" }', 'One')).not.toContain('part = "two"')
    expect(styledDeviceNames("export const DEVICES = ['desktop', 'phone'] as const")).toEqual(['desktop', 'phone'])
  })
})

import { describe, expect, test } from 'bun:test'
import { checkStyledParts, type StyledPartsInput, styledDeviceNames, styledElementNames, styledElementSource } from './styled-parts.ts'

const documentation = `
<!-- styled-parts:start -->
| Element | Parts |
| --- | --- |
| \`segnavia-caption\` | \`caption\`, \`word\`, \`word-current\`, \`word-spoken\` |
| \`segnavia-device\` | \`device-desktop\`, \`device-option\`, \`device-option-checked\`, \`device-phone\` |
| \`segnavia-player\` | \`body\`, \`device-desktop\`, \`device-option\`, \`device-option-checked\`, \`device-phone\`, \`play-button\` |
<!-- styled-parts:end -->`

const input: StyledPartsInput = {
  docsPath: 'docs/architecture.md',
  documentation,
  elements: ['segnavia-caption', 'segnavia-device', 'segnavia-player'],
  devices: ['desktop', 'phone'],
  sources: {
    'segnavia-caption': {
      path: 'caption.ts',
      text: `return '<p part="caption"></p>'
        const wordParts = { current: 'word word-current', spoken: 'word word-spoken' } as const
        const mark = index === selected ? 'current' : index < selected ? 'spoken' : null
        span.setAttribute('part', mark ? wordParts[mark] : 'word')`,
    },
    'segnavia-device': {
      path: 'device.ts',
      text: `<button part="device-option device-\${device}">; button.part.toggle('device-option-checked', checked)`,
    },
    'segnavia-player': {
      path: 'player.ts',
      text: `const DEVICE_EXPORT_PARTS = ['device-option', 'device-option-checked', ...DEVICES.map((device) => \`device-\${device}\`)].join(
          ',',
        )
        <div part="body"><x exportparts="button:play-button"></x><x exportparts="\${DEVICE_EXPORT_PARTS}"></x>`,
    },
  },
}

describe('styled parts', () => {
  test('accepts the documented parts for every styled element', () => {
    expect(checkStyledParts(input)).toEqual([])
  })

  test('fails when a source part is renamed without changing the table', () => {
    const player = input.sources['segnavia-player']
    if (!player) throw new Error('missing player fixture')
    const sources = { ...input.sources, 'segnavia-player': { ...player, text: player.text.replace('part="body"', 'part="shell"') } }
    expect(checkStyledParts({ ...input, sources }).map((finding) => finding.message)).toEqual([
      'segnavia-player parts differ from its source: add shell; remove body.',
    ])
  })

  test('fails when a caption mark is renamed without changing its part lookup', () => {
    const caption = input.sources['segnavia-caption']
    if (!caption) throw new Error('missing caption fixture')
    const sources = { ...input.sources, 'segnavia-caption': { ...caption, text: caption.text.replace("? 'spoken'", "? 'heard'") } }
    expect(checkStyledParts({ ...input, sources }).map((finding) => finding.message)).toContain(
      'cannot resolve a dynamic part value; teach checkStyledParts how this public part is formed.',
    )
  })

  test('fails when the player device option is renamed without changing the table', () => {
    const player = input.sources['segnavia-player']
    if (!player) throw new Error('missing player fixture')
    const sources = { ...input.sources, 'segnavia-player': { ...player, text: player.text.replace("'device-option'", "'device-choice'") } }
    expect(checkStyledParts({ ...input, sources }).map((finding) => finding.message)).toContain(
      'segnavia-player parts differ from its source: add device-choice; remove device-option.',
    )
  })

  test('finds an undocumented part written with a single-quoted attribute', () => {
    const player = input.sources['segnavia-player']
    if (!player) throw new Error('missing player fixture')
    const sources = { ...input.sources, 'segnavia-player': { ...player, text: `${player.text}<div part='extra'></div>` } }
    expect(checkStyledParts({ ...input, sources }).map((finding) => finding.message)).toContain(
      'segnavia-player parts differ from its source: add extra.',
    )
  })

  test('refuses part property assignments and dynamic exportparts', () => {
    const player = input.sources['segnavia-player']
    if (!player) throw new Error('missing player fixture')
    const sources = {
      ...input.sources,
      'segnavia-player': { ...player, text: `${player.text}; node.part = 'extra'; node.setAttribute('exportparts', 'button:extra')` },
    }
    expect(checkStyledParts({ ...input, sources }).map((finding) => finding.message)).toEqual([
      'cannot resolve a .part assignment; use a part attribute or teach checkStyledParts how this public part is formed.',
      'cannot resolve a setAttribute exportparts value; use an exportparts attribute or teach checkStyledParts how this public part is formed.',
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

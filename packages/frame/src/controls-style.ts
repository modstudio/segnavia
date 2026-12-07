// Functional sizes shared by the styled components. Hosts paint them through
// their documented parts; this stylesheet owns only behavior and geometry.
export const TOKENS_CSS = `
:host{
  --_control-size:var(--segnavia-control-size,36px);
  --_play-size:var(--segnavia-play-size,48px);
}
:host([hidden]),:host([data-empty]){display:none}
`

export const FOCUS_RING = 'outline:2px solid currentColor;outline-offset:2px'

export function buttonChrome(...selectors: string[]): string {
  const select = (state = '') => selectors.map((value) => (value.includes('&') ? value.replace('&', state) : `${value}${state}`)).join(',')
  const selector = select()
  return `${selector}{all:unset;box-sizing:border-box;display:inline-grid;place-items:center;inline-size:var(--_control-size);block-size:var(--_control-size);cursor:pointer}
${select(':focus-visible')}{${FOCUS_RING}}
${select('[disabled]')}{cursor:default}`
}

export const BUTTON_CSS = `
:host{display:inline-flex}
${buttonChrome('button')}
svg{inline-size:20px;block-size:20px}
slot{display:inline-grid;place-items:center;inline-size:20px;block-size:20px;pointer-events:none}
slot[hidden]{display:none}
slot::slotted(*){inline-size:20px;block-size:20px}
[dir="rtl"] .mirror{transform:scaleX(-1)}
`

export const READOUT_CSS = ':host{display:inline-block;white-space:nowrap}'

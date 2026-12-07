import { TOKENS_CSS } from './controls-style.ts'

export const DEVICE_CONTROL_CSS = `${TOKENS_CSS}
:host{display:inline-flex}
[role="radiogroup"]{display:inline-flex;align-items:center;padding:2px}
[role="radio"]{all:unset;box-sizing:border-box;padding-block:4px;padding-inline:8px;line-height:20px;cursor:pointer;white-space:nowrap}
[role="radio"]:focus-visible{outline:2px solid currentColor;outline-offset:2px}
`

export function deviceKeyStep(key: string, direction: 'ltr' | 'rtl'): number {
  if (key === 'ArrowDown') return 1
  if (key === 'ArrowUp') return -1
  if (key === 'ArrowRight') return direction === 'rtl' ? -1 : 1
  if (key === 'ArrowLeft') return direction === 'rtl' ? 1 : -1
  return 0
}

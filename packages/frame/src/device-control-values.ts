import { TOKENS_CSS } from './controls-style.ts'

export const DEVICE_CONTROL_CSS = `${TOKENS_CSS}
:host{display:inline-flex}
[role="radiogroup"]{display:inline-flex;align-items:center;padding:2px;border-radius:var(--_radius-toggle);background:var(--_line)}
[role="radio"]{all:unset;box-sizing:border-box;padding-block:4px;padding-inline:8px;border-radius:var(--_radius-mark);color:var(--_muted);font-size:12px;line-height:20px;cursor:pointer;white-space:nowrap}
[role="radio"][aria-checked="true"]{background:var(--_surface);color:var(--_ink)}
[role="radio"]:focus-visible{outline:2px solid var(--_accent);outline-offset:1px}
`

export function deviceKeyStep(key: string, direction: 'ltr' | 'rtl'): number {
  if (key === 'ArrowDown') return 1
  if (key === 'ArrowUp') return -1
  if (key === 'ArrowRight') return direction === 'rtl' ? -1 : 1
  if (key === 'ArrowLeft') return direction === 'rtl' ? 1 : -1
  return 0
}

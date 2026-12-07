import { FOCUS_RING } from './controls-style.ts'

export const NOTES_CSS = `<style data-segnavia-authoring>
[data-authoring-notes]{display:grid;gap:6px;padding:12px}
[data-authoring-notes] textarea{box-sizing:border-box;inline-size:100%;min-block-size:96px;resize:block;padding:9px 10px}
[data-authoring-notes] textarea:focus-visible{${FOCUS_RING}}
[data-authoring-status]{min-block-size:1.4em}
[data-authoring-status] button{all:unset;cursor:pointer}
</style>`

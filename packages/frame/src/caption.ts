// The styled text components: the spoken line and the speaker notes.
//
//   <segnavia-caption for="stage">   the narration, each word lit as it is spoken
//   <segnavia-notes for="stage">     the current slide's notes
//
// Both read in their text's own direction and language, whatever the page
// around them, and set data-empty when the slide has nothing to show.

import { resolveDirection, splitWords } from '@segnavia/format'
import { captionHasContent } from './caption-visibility.ts'
import { SegnaviaDeckControl } from './control.ts'
import type { DeckState } from './controller.ts'
import { TOKENS_CSS } from './controls-style.ts'

export class SegnaviaCaption extends SegnaviaDeckControl {
  private slide = -1
  protected styles() {
    return `${TOKENS_CSS}:host{display:block;font-size:var(--segnavia-caption-size,clamp(15px,1.5vw + 8px,20px));line-height:1.5;
        text-align:var(--segnavia-caption-align,center);color:var(--_muted);--_caption-background:transparent;--_caption-padding-inline:0px;
        --_caption-current-background:color-mix(in srgb,var(--_accent) 28%,transparent);--_caption-current-ink:var(--_ink)}
      p{margin:0;unicode-bidi:plaintext}
      .line{background:var(--_caption-background);box-decoration-break:clone;padding-inline:var(--_caption-padding-inline)}
      .line:empty{display:none}
      .word-spoken{color:var(--_ink)}
      .word-current{color:var(--_caption-current-ink);background:var(--_caption-current-background);border-radius:var(--_radius-mark);box-shadow:0 0 0 2px var(--_caption-current-background)}
      @media (prefers-reduced-motion:no-preference){span{transition:color .12s,background-color .12s}}`
  }
  protected markup() {
    return '<p part="caption"><span class="line"></span></p>'
  }
  // Words are laid out once per slide and only their classes change as they
  // are spoken, so the line never reflows under the reader.
  protected renderDeck(state: DeckState) {
    const line = this.root.querySelector('p') as HTMLParagraphElement
    const box = line.querySelector('.line') as HTMLSpanElement
    const narration = state.slide?.narration
    const hidden = !captionHasContent(state)
    this.toggleAttribute('data-empty', hidden)
    if (hidden) {
      box.replaceChildren()
      this.slide = -1
      return
    }
    if (this.slide !== state.index) {
      this.slide = state.index
      box.replaceChildren()
      if (narration) {
        line.dir = resolveDirection(narration.dir, narration.lang ?? state.deck?.lang, narration.text)
        line.lang = narration.lang ?? state.deck?.lang ?? ''
        for (const word of splitWords(narration.text)) {
          const span = document.createElement('span')
          span.textContent = word
          box.append(span, ' ')
        }
      }
    }
    const wordParts = {
      current: 'word word-current',
      spoken: 'word word-spoken',
    } as const
    box.querySelectorAll(':scope > span').forEach((span, index) => {
      const mark = index === state.word ? 'current' : state.word !== null && index < state.word ? 'spoken' : null
      span.className = mark ? `word-${mark}` : ''
      span.setAttribute('part', mark ? wordParts[mark] : 'word')
    })
  }
}

export class SegnaviaNotes extends SegnaviaDeckControl {
  protected styles() {
    return `${TOKENS_CSS}:host{display:block}
      h2{margin:0 0 8px;font-size:13px;font-weight:600;color:var(--_muted)}
      p{margin:0;white-space:pre-wrap;unicode-bidi:plaintext}`
  }
  protected markup() {
    return '<h2 part="heading"></h2><p part="notes" dir="auto"></p>'
  }
  protected renderDeck(state: DeckState) {
    const notes = state.slide?.notes ?? ''
    this.toggleAttribute('data-empty', !notes)
    ;(this.root.querySelector('h2') as HTMLElement).textContent = this.labels.notes
    const text = this.root.querySelector('p') as HTMLParagraphElement
    text.textContent = notes
    text.lang = state.deck?.lang ?? ''
  }
}
